import { Prisma } from "@prisma/client";

import { describeRegisterReceipt } from "@/lib/admin/register-sales";
import { usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { prisma } from "@/lib/prisma";
import { formatJstDateKey, getJstDayBounds } from "@/lib/time/dates";

type ReceiptRow = Parameters<typeof describeRegisterReceipt>[0];

const singleAccount = Prisma.sql`
  (SELECT MIN(account_id) FROM neutral_register.sales HAVING MIN(account_id) = MAX(account_id))
`;

// Legacy receipts have only a single staff column. New receipts attribute each customer individually.
function employeeReceipt(employeeId: string) {
  return Prisma.sql`CASE WHEN NULLIF(s.sale_json->'customers'->0->>'staffId', '') IS NULL
    THEN s.staff_id = ${employeeId}
    ELSE EXISTS (SELECT 1 FROM jsonb_array_elements(s.sale_json->'customers') p WHERE p->>'staffId' = ${employeeId})
    END`;
}

export async function readRegisterStaffReceipts(employeeIds: string[], from: string, through: string) {
  if (!employeeIds.length || from > through) return [];
  const selected = new Set(employeeIds);
  const rows = await prisma.$queryRaw<ReceiptRow[]>`
    SELECT s.id, s.store_id, s.staff_id, s.registered_at, s.sale_json FROM neutral_register.sales s
    WHERE s.account_id = ${singleAccount} AND COALESCE(s.sale_json->>'status','active') = 'active'
      AND s.registered_at >= ${getJstDayBounds(from).start} AND s.registered_at < ${getJstDayBounds(through).end}
      ${employeeIds.length === 1 ? Prisma.sql`AND ${employeeReceipt(employeeIds[0])}` : Prisma.empty}
    ORDER BY s.registered_at DESC, s.id DESC
  `;
  return rows.flatMap((row) => {
    const receipt = describeRegisterReceipt(row);
    const day = formatJstDateKey(receipt.time);
    if (!usesRegisterSales(day, receipt.store.id)) return [];
    return receipt.staff.filter(({ id }) => selected.has(id)).map((staff) => ({
      employeeId: staff.id,
      id: receipt.id, store: receipt.store, time: receipt.time.toISOString(),
      day, payment: receipt.payment, timeKnown: receipt.backfill?.timeKnown ?? true,
      amount: staff.total, customerCount: staff.customers,
    }));
  });
}

export async function readEmployeeRegisterReceipts(employeeId: string, from: string, through: string) {
  const receipts = await readRegisterStaffReceipts([employeeId], from, through);
  return receipts.map(({ id, store, time, day, payment, timeKnown, amount, customerCount }) => ({
    id, store, time, day, payment, timeKnown, amount, customerCount,
  }));
}

export type KioskRegisterReceipt = Awaited<ReturnType<typeof readEmployeeRegisterReceipts>>[number];

export async function correctedEmployeeReceipts(saleIds: string[]) {
  if (!saleIds.length) return [];
  const rows = await prisma.$queryRaw<{ sale_id: string }[]>`
    SELECT DISTINCT sale_id FROM neutral_register.sale_corrections
    WHERE account_id = ${singleAccount} AND sale_id IN (${Prisma.join(saleIds)})
  `;
  return rows.map(({ sale_id }) => sale_id);
}

export async function pendingEmployeeSalesRequests(employeeId: string, saleIds: string[]) {
  if (!saleIds.length) return [];
  const rows = await prisma.$queryRaw<{ sale_id: string }[]>`
    SELECT sale_id FROM neutral_register.sale_change_requests
    WHERE employee_id = ${employeeId} AND sale_id IN (${Prisma.join(saleIds)}) AND resolved_at IS NULL
  `;
  return rows.map(({ sale_id }) => sale_id);
}

export async function requestRegisterSaleChange(employeeId: string, saleId: string, day: string, reason: string) {
  const { start, end } = getJstDayBounds(day);
  return prisma.$transaction(async (tx) => {
    const [sale] = await tx.$queryRaw<{ account_id: string; store_id: string }[]>`
      SELECT s.account_id, s.store_id FROM neutral_register.sales s
      WHERE s.id = ${saleId} AND s.account_id = ${singleAccount}
        AND COALESCE(s.sale_json->>'status','active') = 'active'
        AND s.registered_at >= ${start} AND s.registered_at < ${end}
        AND ${employeeReceipt(employeeId)}
      FOR UPDATE OF s
    `;
    if (!sale || !usesRegisterSales(day, sale.store_id)) return false;
    await tx.$executeRaw`
      INSERT INTO neutral_register.sale_change_requests (id, account_id, sale_id, employee_id, reason)
      VALUES (${crypto.randomUUID()}::uuid, ${sale.account_id}, ${saleId}, ${employeeId}, ${reason})
      ON CONFLICT (account_id, sale_id, employee_id) WHERE resolved_at IS NULL DO NOTHING
    `;
    return true;
  });
}
