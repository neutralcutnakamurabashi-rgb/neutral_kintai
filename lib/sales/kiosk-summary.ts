import { verifyPin } from "@/lib/auth/password";
import { getCurrentPayrollPeriod } from "@/lib/monthly/period";
import {
  formatJstDateKey,
  formatJstDateShort,
} from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

export type KioskSalesSummaryRow = {
  workDate: string;
  dateLabel: string;
  amount: number;
  customerCount: number;
};

export type KioskSalesSummary = {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  periodAmount: number;
  periodCustomers: number;
  rows: KioskSalesSummaryRow[];
};

export type KioskSalesSummaryResult =
  | { ok: true; summary: KioskSalesSummary }
  | { ok: false; error: string; status: number };

export async function getKioskSalesSummary(
  employeeId: string,
  pin: string,
): Promise<KioskSalesSummaryResult> {
  if (!employeeId || !pin || !/^\d{4}$/.test(pin)) {
    return { ok: false, error: "入力が正しくありません", status: 400 };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, pinHash: true, isActive: true },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 401 };
  }

  const valid = await verifyPin(pin, employee.pinHash);
  if (!valid) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  const todayKey = formatJstDateKey(new Date());
  const period = getCurrentPayrollPeriod(todayKey);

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
    },
  });

  let periodAmount = 0;
  let periodCustomers = 0;
  const rows: KioskSalesSummaryRow[] = records.map((record) => {
    periodAmount += record.amount;
    periodCustomers += record.customerCount;
    const workDate = formatJstDateKey(record.workDate);
    return {
      workDate,
      dateLabel: formatJstDateShort(workDate),
      amount: record.amount,
      customerCount: record.customerCount,
    };
  });

  return {
    ok: true,
    summary: {
      periodLabel: period.label,
      periodStart: formatJstDateKey(period.startDate),
      periodEnd: formatJstDateKey(period.endDate),
      periodAmount,
      periodCustomers,
      rows,
    },
  };
}
