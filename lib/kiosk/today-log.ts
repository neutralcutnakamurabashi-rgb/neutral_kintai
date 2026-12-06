import type { TimeEntryType } from "@prisma/client";

import type { AttendanceStatus } from "@/lib/attendance/status";
import { statusLabel } from "@/lib/attendance/status";
import { verifyPin } from "@/lib/auth/password";
import { formatPunchTime, punchActionLabels } from "@/lib/kiosk/labels";
import type { KioskPunchType } from "@/lib/kiosk/types";
import { loadTodayTimeEntries } from "@/lib/kiosk/load-today-entries";
import {
  buildPunchContext,
  countCompletedBreaks,
  getAllowedPunchTypes,
} from "@/lib/kiosk/punch-rules";
import {
  formatJstDateKey,
  formatJstDateLabel,
  getJstDayBounds,
} from "@/lib/time/dates";
import { parseMoveToStoreId } from "@/lib/time/parse-entry";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { isSakuradaiStoreName, sakuradaiRegisterStore, usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { getEmployeeTodaySales } from "@/lib/sales/kiosk-service";
import { prisma } from "@/lib/prisma";

export type KioskTodayLogEntry = {
  time: string;
  label: string;
  detail?: string;
};

export type KioskTodayLog = {
  workDateLabel: string;
  status: AttendanceStatus;
  statusLabel: string;
  entries: KioskTodayLogEntry[];
  allowedPunchTypes: KioskPunchType[];
  completedBreakCount: number;
  alert?: string;
  registerSalesEnabled?: boolean;
  manualSalesAtClockOut?: boolean;
  todaySales?: {
    amount: number;
    customerCount: number;
  } | null;
};

export type KioskTodayLogResult =
  | { ok: true; log: KioskTodayLog }
  | { ok: false; error: string; status: number };

function mapEntryLabel(
  type: TimeEntryType,
  storeName: string,
  moveToStoreName: string | null,
): { label: string; detail?: string } {
  const punchType = type as KioskPunchType;
  const label = punchActionLabels[punchType] ?? type;

  if (type === "STORE_MOVE" && moveToStoreName) {
    return { label, detail: `${storeName} → ${moveToStoreName}` };
  }

  if (type !== "STORE_MOVE") {
    return { label, detail: storeName };
  }

  return { label, detail: storeName };
}

function buildAlert(status: AttendanceStatus): string | undefined {
  if (status === "on_break") {
    return "休憩終了がまだ押されていません";
  }
  if (status === "moving") {
    return "移動先店舗への到着打刻をお忘れなく";
  }
  return undefined;
}

export async function getKioskTodayLog(
  employeeId: string,
  pin: string,
  storeId: string,
): Promise<KioskTodayLogResult> {
  if (!employeeId || !pin || !/^\d{4}$/.test(pin)) {
    return { ok: false, error: "入力が正しくありません", status: 400 };
  }

  if (!storeId) {
    return { ok: false, error: "店舗が指定されていません", status: 400 };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      pinHash: true,
      isActive: true,
      role: true,
    },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 401 };
  }

  const valid = await verifyPin(pin, employee.pinHash);
  if (!valid) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  const workDateKey = formatJstDateKey(new Date());
  const { start, end } = getJstDayBounds(workDateKey);

  const [entries, stores, computed, rawEntries] = await Promise.all([
    prisma.timeEntry.findMany({
      where: {
        employeeId,
        recordedAt: { gte: start, lt: end },
      },
      include: { store: { select: { name: true } } },
      orderBy: { recordedAt: "asc" },
    }),
    prisma.store.findMany({ select: { id: true, name: true } }),
    buildEffectiveWorkSession(employeeId, workDateKey),
    loadTodayTimeEntries(employeeId, workDateKey),
  ]);

  const punchContext = buildPunchContext(rawEntries);
  const allowedPunchTypes = getAllowedPunchTypes(punchContext, { storeId });

  const storeNames = new Map(stores.map((store) => [store.id, store.name]));
  const sakuradai = isSakuradaiStoreName(storeNames.get(storeId));
  const registerSalesEnabled = usesRegisterSales(workDateKey, sakuradai ? sakuradaiRegisterStore : undefined);
  const manualSalesAtClockOut = sakuradai && !registerSalesEnabled;
  const manualStoreCode = manualSalesAtClockOut && usesRegisterSales(workDateKey) ? sakuradaiRegisterStore : null;
  const todaySales = registerSalesEnabled ? null : await getEmployeeTodaySales(employeeId, workDateKey, manualStoreCode);


  const logEntries: KioskTodayLogEntry[] = entries.map((entry) => {
    const moveToStoreId = parseMoveToStoreId(entry.deviceLabel);
    const mapped = mapEntryLabel(
      entry.type,
      entry.store.name,
      moveToStoreId ? (storeNames.get(moveToStoreId) ?? null) : null,
    );

    return {
      time: formatPunchTime(entry.recordedAt),
      label: mapped.label,
      detail: mapped.detail,
    };
  });

  const status: AttendanceStatus =
    computed?.status === "working" ||
    computed?.status === "on_break" ||
    computed?.status === "moving" ||
    computed?.status === "off"
      ? computed.status
      : "off";

  return {
    ok: true,
    log: {
      workDateLabel: formatJstDateLabel(workDateKey),
      status,
      statusLabel: statusLabel(status),
      entries: logEntries,
      allowedPunchTypes,
      completedBreakCount: countCompletedBreaks(rawEntries),
      alert: buildAlert(status),
      registerSalesEnabled,
      manualSalesAtClockOut,
      todaySales: todaySales
        ? {
            amount: todaySales.amount,
            customerCount: todaySales.customerCount,
          }
        : null,
    },
  };
}
