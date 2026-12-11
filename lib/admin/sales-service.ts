import type { SessionUser } from "@/lib/auth/types";
import { getClosingPeriod, type ClosingPeriod } from "@/lib/admin/context";
import { validateWorkDateInPeriod } from "@/lib/admin/attendance-shared";
import type {
  AdminDailySalesRow,
  AdminSalesManagementDetail,
  AdminSalesManagementRow,
} from "@/lib/admin/types";
import { EMPLOYEE_ORDER_BY } from "@/lib/employee/sort-order";
import type { PayrollPeriod } from "@/lib/monthly/period";
import { getCurrentPayrollPeriod } from "@/lib/monthly/period";
import { getEmployeeSalesSnapshots, readEmployeeDailySales, summarizeEmployeeSales } from "@/lib/sales/queries";
import { sakuradaiRegisterStore, usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { writeDailySalesToSheet } from "@/lib/sales/sync-to-sheet";
import {
  formatJstDateKey,
  formatJstDateLabel,
  formatJstDateShort,
  parseWorkDate,
} from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

export type AdminSalesUpsertInput = {
  workDate: string;
  amount: number;
  customerCount: number;
};

export type AdminSalesUpsertResult =
  | {
      ok: true;
      deleted: boolean;
      sheetSynced: boolean;
      sheetNote: string | null;
    }
  | { ok: false; error: string; status: number };

function mapSource(
  source: Awaited<ReturnType<typeof readEmployeeDailySales>>[number]["source"],
): AdminDailySalesRow["source"] {
  switch (source) {
    case "REGISTER":
      return "register";
    case "REGISTER_AND_MANUAL":
      return "register_and_manual";
    case "KIOSK":
      return "kiosk";
    case "ADMIN":
      return "admin";
    default:
      return "sheet";
  }
}

export function closingPeriodAsPayrollPeriod(
  closing: ClosingPeriod,
): PayrollPeriod {
  return {
    startDate: closing.startDate,
    endDate: closing.endDate,
    label: closing.label,
  };
}

/** 売上一覧・詳細のデフォルト表示期間（未確定の締め期間。未設定時はカレンダー当期） */
export function defaultSalesViewPeriod(closing: ClosingPeriod): PayrollPeriod {
  if (closing.id) {
    return closingPeriodAsPayrollPeriod(closing);
  }
  return getCurrentPayrollPeriod();
}

/** 表示中の期間が編集可能か（未確定の締め期間と一致するときのみ） */
export function isSalesPeriodEditable(
  viewed: PayrollPeriod,
  closing: ClosingPeriod,
): boolean {
  return (
    closing.status === "open" &&
    closing.id != null &&
    formatJstDateKey(viewed.startDate) === formatJstDateKey(closing.startDate)
  );
}

/** 過去の期間を閲覧中は期間末日を、当期間は本日を基準に「直近の売上」を計算する */
function referenceDateKeyForPeriod(period: PayrollPeriod): string {
  const todayKey = formatJstDateKey(new Date());
  const periodEndKey = formatJstDateKey(period.endDate);
  return periodEndKey < todayKey ? periodEndKey : todayKey;
}

export async function getSalesManagementOverview(
  period: PayrollPeriod = getCurrentPayrollPeriod(),
): Promise<{
  periodStart: string;
  periodEnd: string;
  rows: AdminSalesManagementRow[];
}> {
  const todayKey = referenceDateKeyForPeriod(period);

  const employees = await prisma.employee.findMany({
    where: { isActive: true },
    select: {
      id: true,
      fullName: true,
      salesSpreadsheetId: true,
      homeStore: { select: { name: true } },
    },
    orderBy: EMPLOYEE_ORDER_BY,
  });

  const snapshots = await getEmployeeSalesSnapshots(
    employees.map((employee) => employee.id),
    todayKey,
    period,
  );

  return {
    periodStart: formatJstDateKey(period.startDate),
    periodEnd: formatJstDateKey(period.endDate),
    rows: employees.map((employee) => {
      const sales = snapshots.get(employee.id);
      return {
        id: employee.id,
        fullName: employee.fullName,
        homeStoreName: employee.homeStore.name,
        hasSalesSheet: Boolean(employee.salesSpreadsheetId),
        periodAmount: sales?.periodAmount ?? 0,
        periodCustomers: sales?.periodCustomerCount ?? 0,
      };
    }),
  };
}

export async function getSalesManagementDetail(
  employeeId: string,
  period: PayrollPeriod = getCurrentPayrollPeriod(),
): Promise<AdminSalesManagementDetail | null> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      fullName: true,
      isActive: true,
      salesSpreadsheetId: true,
      homeStore: { select: { name: true } },
    },
  });

  if (!employee || !employee.isActive) {
    return null;
  }

  const referenceDateKey = referenceDateKeyForPeriod(period);
  const records = await readEmployeeDailySales([employeeId], referenceDateKey, period);
  const snapshots = summarizeEmployeeSales([employeeId], records, referenceDateKey, period);
  const sales = snapshots.get(employeeId);

  return {
    id: employee.id,
    fullName: employee.fullName,
    homeStoreName: employee.homeStore.name,
    salesSpreadsheetId: employee.salesSpreadsheetId,
    latestAmount: sales?.latestAmount ?? null,
    latestCustomers: sales?.latestCustomerCount ?? null,
    latestSalesDateLabel: sales?.latestDateKey
      ? formatJstDateShort(sales.latestDateKey)
      : null,
    periodAmount: sales?.periodAmount ?? 0,
    periodCustomers: sales?.periodCustomerCount ?? 0,
    periodStart: formatJstDateKey(period.startDate),
    periodEnd: formatJstDateKey(period.endDate),
    rows: records
      .filter(({ workDate }) => workDate >= period.startDate && workDate <= period.endDate)
      .sort((a, b) => b.workDate.getTime() - a.workDate.getTime())
      .map((record) => {
        const workDate = formatJstDateKey(record.workDate);
        return {
          workDate,
          dateLabel: formatJstDateLabel(workDate),
          amount: record.amount,
          customerCount: record.customerCount,
          source: mapSource(record.source),
        };
      }),
  };
}

export async function upsertAdminDailySales(
  reviewer: SessionUser,
  employeeId: string,
  input: AdminSalesUpsertInput,
): Promise<AdminSalesUpsertResult> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "売上の編集はオーナーのみ実行できます",
      status: 403,
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.workDate)) {
    return { ok: false, error: "日付の形式が正しくありません", status: 400 };
  }

  if (
    !Number.isInteger(input.amount) ||
    !Number.isInteger(input.customerCount) ||
    input.amount < 0 ||
    input.customerCount < 0
  ) {
    return {
      ok: false,
      error: "売上・客数は0以上の整数で入力してください",
      status: 400,
    };
  }

  const dbPeriod = await getClosingPeriod();
  if (!dbPeriod.id) {
    return { ok: false, error: "締め期間が設定されていません", status: 409 };
  }
  if (dbPeriod.status === "closed") {
    return {
      ok: false,
      error: "確定済みの期間には修正できません",
      status: 409,
    };
  }

  const dateCheck = validateWorkDateInPeriod(
    input.workDate,
    dbPeriod.startDate,
    dbPeriod.endDate,
  );
  if (!dateCheck.ok) {
    return {
      ok: false,
      error: `日付は締め期間（${dbPeriod.label}）内で指定してください`,
      status: dateCheck.status,
    };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { fullName: true, isActive: true },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const workDate = parseWorkDate(input.workDate);
  const deleting = input.amount === 0 && input.customerCount === 0;
  const registerDay = usesRegisterSales(input.workDate);

  const saved = await prisma.$transaction(async (tx) => {
    if (registerDay) {
      const existing = !usesRegisterSales(input.workDate, sakuradaiRegisterStore)
        ? await tx.dailySales.findUnique({
            where: { employeeId_workDate: { employeeId, workDate } },
            select: { manualStoreCode: true },
          })
        : null;
      if (existing?.manualStoreCode !== sakuradaiRegisterStore) return false;
    }

    if (deleting) {
      await tx.dailySales.deleteMany({
        where: { employeeId, workDate },
      });
    } else {
      await tx.dailySales.upsert({
        where: {
          employeeId_workDate: { employeeId, workDate },
        },
        create: {
          employeeId,
          workDate,
          amount: input.amount,
          customerCount: input.customerCount,
          source: "ADMIN",
        },
        update: {
          amount: input.amount,
          customerCount: input.customerCount,
          source: "ADMIN",
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: deleting ? "SALES_DELETED" : "SALES_UPDATED",
        target: `${employee.fullName} / ${input.workDate}`,
        detail: deleting
          ? "管理画面から削除"
          : `¥${input.amount.toLocaleString()} / ${input.customerCount}客`,
      },
    });
    return true;
  });

  if (!saved) {
    return { ok: false, error: "この日の売上はレジから集計されます。売上登録履歴から会計を修正してください。", status: 409 };
  }

  let sheetSynced = false;
  let sheetNote: string | null = null;

  if (!deleting) {
    const sheetWrite = await writeDailySalesToSheet({
      employeeId,
      workDateKey: input.workDate,
      amount: input.amount,
      customerCount: input.customerCount,
    });
    sheetSynced = sheetWrite.synced;
    sheetNote = sheetWrite.sheetNote;
  }

  return { ok: true, deleted: deleting, sheetSynced, sheetNote };
}
