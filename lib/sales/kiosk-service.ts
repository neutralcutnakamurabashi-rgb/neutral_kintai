import { Prisma } from "@prisma/client";

import { verifyPin } from "@/lib/auth/password";
import { getClosingPeriod } from "@/lib/admin/context";
import { isSakuradaiStoreName, sakuradaiRegisterStore, usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { writeKioskSalesToSheet } from "@/lib/sales/sync-to-sheet";
import {
  formatJstDateKey,
  formatJstDateLabel,
  parseWorkDate,
} from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

export type KioskTodaySales = {
  amount: number;
  customerCount: number;
  workDateKey: string;
};

export type KioskSalesSubmitResult =
  | {
      ok: true;
      message: string;
      sales: KioskTodaySales;
      sheetSynced: boolean;
      sheetNote: string | null;
    }
  | { ok: false; error: string; status: number };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export async function getEmployeeTodaySales(
  employeeId: string,
  workDateKey = formatJstDateKey(new Date()),
  manualStoreCode: string | null = null,
): Promise<KioskTodaySales | null> {
  const record = await prisma.dailySales.findUnique({
    where: {
      employeeId_workDate: {
        employeeId,
        workDate: parseWorkDate(workDateKey),
      },
    },
    select: {
      amount: true,
      customerCount: true,
      manualStoreCode: true,
    },
  });

  if (!record || record.manualStoreCode !== manualStoreCode) return null;

  return {
    amount: record.amount,
    customerCount: record.customerCount,
    workDateKey,
  };
}

export async function submitKioskDailySales(input: {
  employeeId: string;
  pin: string;
  amount: number;
  customerCount: number;
  workDateKey?: string;
  storeId?: string;
}): Promise<KioskSalesSubmitResult> {
  if (!input.employeeId || !input.pin || !/^\d{4}$/.test(input.pin)) {
    return { ok: false, error: "入力が正しくありません", status: 400 };
  }

  if (
    !Number.isInteger(input.amount) ||
    !Number.isInteger(input.customerCount) ||
    input.amount < 0 ||
    input.customerCount < 0
  ) {
    return { ok: false, error: "売上・客数は0以上の整数で入力してください", status: 400 };
  }

  const todayKey = formatJstDateKey(new Date());
  const workDateKey = input.workDateKey?.trim() || todayKey;

  if (!DATE_PATTERN.test(workDateKey)) {
    return { ok: false, error: "日付の形式が正しくありません", status: 400 };
  }

  if (workDateKey > todayKey) {
    return { ok: false, error: "未来の日付には登録できません", status: 400 };
  }

  const afterCutover = usesRegisterSales(workDateKey);
  const sakuradaiManual = afterCutover && !usesRegisterSales(workDateKey, sakuradaiRegisterStore);
  if (afterCutover && !sakuradaiManual) {
    return { ok: false, error: "この日の売上は会計から集計します。訂正は該当の会計から依頼してください。", status: 409 };
  }

  const closingPeriod = await getClosingPeriod();
  if (!closingPeriod.id || closingPeriod.status === "closed") {
    return {
      ok: false,
      error: "確定済みの期間には売上を登録できません",
      status: 409,
    };
  }

  const periodStart = formatJstDateKey(closingPeriod.startDate);
  const periodEnd = formatJstDateKey(closingPeriod.endDate);
  if (workDateKey < periodStart || workDateKey > periodEnd) {
    return {
      ok: false,
      error: `売上の修正は現在の締め期間（${closingPeriod.label}）内のみできます`,
      status: 400,
    };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: input.employeeId },
    select: {
      id: true,
      fullName: true,
      pinHash: true,
      isActive: true,
    },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 401 };
  }

  const valid = await verifyPin(input.pin, employee.pinHash);
  if (!valid) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  const isToday = workDateKey === todayKey;
  const [computed, existingSales, store] = await Promise.all([
    buildEffectiveWorkSession(input.employeeId, workDateKey),
    prisma.dailySales.findUnique({
      where: {
        employeeId_workDate: {
          employeeId: input.employeeId,
          workDate: parseWorkDate(workDateKey),
        },
      },
      select: { id: true, manualStoreCode: true },
    }),
    sakuradaiManual && typeof input.storeId === "string" && input.storeId
      ? prisma.store.findUnique({ where: { id: input.storeId }, select: { id: true, name: true } })
      : null,
  ]);

  if (sakuradaiManual && existingSales?.manualStoreCode !== sakuradaiRegisterStore) {
    const workedAtStore = store && isSakuradaiStoreName(store.name)
      && computed?.segments.some((segment) => segment.type === "WORK" && segment.storeId === store.id);
    if (!workedAtStore || existingSales) {
      return { ok: false, error: "桜台店の勤務分だけ手入力できます。桜台店の打刻と売上を確認してください。", status: 409 };
    }
  }
  const manualStoreCode = sakuradaiManual ? sakuradaiRegisterStore : null;

  if (!computed?.startedAt && !existingSales) {
    return {
      ok: false,
      error: isToday
        ? "本日の出勤打刻がありません。先に出勤してください"
        : `${formatJstDateLabel(workDateKey)}の出勤打刻がありません`,
      status: 400,
    };
  }

  const workDate = parseWorkDate(workDateKey);
  const record = await prisma.dailySales.upsert({
    where: {
      employeeId_workDate: {
        employeeId: input.employeeId,
        workDate,
      },
      ...(sakuradaiManual ? { manualStoreCode: sakuradaiRegisterStore } : {}),
    },
    create: {
      employeeId: input.employeeId,
      workDate,
      amount: input.amount,
      customerCount: input.customerCount,
      source: "KIOSK",
      manualStoreCode,
    },
    update: {
      amount: input.amount,
      customerCount: input.customerCount,
      source: "KIOSK",
      manualStoreCode,
    },
    select: {
      amount: true,
      customerCount: true,
    },
  }).catch((error: unknown) => {
    if (sakuradaiManual && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  });
  if (!record) return { ok: false, error: "この日の売上が更新されました。再読み込みして確認してください。", status: 409 };

  const sheetWrite = await writeKioskSalesToSheet(
    input.employeeId,
    record.amount,
    record.customerCount,
    workDateKey,
  );

  return {
    ok: true,
    message: isToday
      ? `${employee.fullName} の売上を記録しました`
      : `${employee.fullName} の${formatJstDateLabel(workDateKey)}の売上を更新しました`,
    sales: {
      amount: record.amount,
      customerCount: record.customerCount,
      workDateKey,
    },
    sheetSynced: sheetWrite.synced,
    sheetNote: sheetWrite.sheetNote,
  };
}
