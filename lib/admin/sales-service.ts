import type { SalesRecordSource } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import { getClosingPeriod } from "@/lib/admin/context";
import type {
  AdminDailySalesRow,
  AdminSalesManagementDetail,
  AdminSalesManagementRow,
} from "@/lib/admin/types";
import { EMPLOYEE_ORDER_BY } from "@/lib/employee/sort-order";
import type { PayrollPeriod } from "@/lib/monthly/period";
import {
  getCurrentPayrollPeriod,
  getPayrollPeriodContainingDate,
} from "@/lib/monthly/period";
import { getEmployeeSalesSnapshots } from "@/lib/sales/queries";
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

function mapSource(source: SalesRecordSource): AdminDailySalesRow["source"] {
  switch (source) {
    case "KIOSK":
      return "kiosk";
    case "ADMIN":
      return "admin";
    default:
      return "sheet";
  }
}

function isDateInPeriod(
  workDateKey: string,
  start: Date,
  end: Date,
): boolean {
  const workDate = parseWorkDate(workDateKey);
  return workDate >= start && workDate <= end;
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
  const [snapshots, periodSales] = await Promise.all([
    getEmployeeSalesSnapshots([employeeId], referenceDateKey),
    getEmployeePeriodSales(employeeId, period),
  ]);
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
    periodStart: periodSales.periodStart,
    periodEnd: periodSales.periodEnd,
    rows: periodSales.rows,
  };
}

export async function getEmployeePeriodSales(
  employeeId: string,
  period: PayrollPeriod = getCurrentPayrollPeriod(),
): Promise<{
  periodStart: string;
  periodEnd: string;
  rows: AdminDailySalesRow[];
}> {
  const records = await prisma.dailySales.findMany({
    where: {
      employeeId,
      workDate: {
        gte: period.startDate,
        lte: period.endDate,
      },
    },
    orderBy: { workDate: "desc" },
    select: {
      workDate: true,
      amount: true,
      customerCount: true,
      source: true,
    },
  });

  return {
    periodStart: formatJstDateKey(period.startDate),
    periodEnd: formatJstDateKey(period.endDate),
    rows: records.map((record) => {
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

  const salesPeriod = getPayrollPeriodContainingDate(input.workDate);
  if (!isDateInPeriod(input.workDate, salesPeriod.startDate, salesPeriod.endDate)) {
    return {
      ok: false,
      error: `日付は締め期間（${salesPeriod.label}）内で指定してください`,
      status: 400,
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

  await prisma.$transaction(async (tx) => {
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
  });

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
