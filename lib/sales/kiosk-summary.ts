import { verifyPin } from "@/lib/auth/password";
import { readEmployeeRegisterReceipts } from "@/lib/sales/kiosk-register-sales";
import { registerSalesCutover, sakuradaiRegisterStore, usesRegisterSales } from "@/lib/sales/register-sales-cutover";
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
  register?: boolean;
  manual?: { amount: number; customerCount: number };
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

  const start = formatJstDateKey(period.startDate);
  const end = formatJstDateKey(period.endDate);
  const cutover = registerSalesCutover();
  const [records, receipts] = await Promise.all([prisma.dailySales.findMany({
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
      manualStoreCode: true,
    },
  }), cutover && cutover <= end
    ? readEmployeeRegisterReceipts(employee.id, cutover > start ? cutover : start, todayKey < end ? todayKey : end)
    : []]);

  const byDate = new Map<string, KioskSalesSummaryRow>();
  for (const record of records) {
    const workDate = formatJstDateKey(record.workDate);
    if (!usesRegisterSales(workDate) || (record.manualStoreCode === sakuradaiRegisterStore
      && !usesRegisterSales(workDate, sakuradaiRegisterStore))) {
      const manual = { amount: record.amount, customerCount: record.customerCount };
      byDate.set(workDate, { workDate, dateLabel: formatJstDateShort(workDate), ...manual, manual });
    }
  }
  for (const receipt of receipts) {
    const row = byDate.get(receipt.day) ?? {
      workDate: receipt.day, dateLabel: formatJstDateShort(receipt.day), amount: 0, customerCount: 0, register: true,
    };
    row.register = true;
    row.amount += receipt.amount;
    row.customerCount += receipt.customerCount;
    byDate.set(receipt.day, row);
  }
  const rows = [...byDate.values()].sort((a, b) => b.workDate.localeCompare(a.workDate));
  const periodAmount = rows.reduce((sum, row) => sum + row.amount, 0);
  const periodCustomers = rows.reduce((sum, row) => sum + row.customerCount, 0);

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
