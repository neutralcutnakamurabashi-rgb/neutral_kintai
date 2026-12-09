import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { formatJstDateKey, formatJstHour, formatJstTime, getJstDayBounds } from "@/lib/time/dates";

export const registerStores = [
  { id: "nakamurabashi", label: "中村橋店" },
  { id: "fujimidai", label: "富士見台店" },
  { id: "sakuradai", label: "桜台店" },
  { id: "oizumigakuen", label: "大泉学園店" },
];
export const registerPayments = ["現金", "PayPay", "Square"];
const receiptLimit = 50_000;
export const receiptPageSize = 50;

export type Choice = { id: string; label: string };
type Item = Choice & { quantity: number; price: number; kind?: "base" | "extra" };
type Backfill = { actorId: string; reason: string; addedAt: string; timeKnown: boolean };
export type Customer = { staffId?: string; staffName?: string; menuId?: string; extraCount?: number; age: string; gender: string };
export type RegisterSale = {
  storeId?: string;
  storeName?: string;
  total: number;
  payment: string;
  staffName?: string;
  gender?: string;
  age?: string;
  status?: string;
  customerCount?: number;
  customers?: Customer[];
  items?: Item[];
  retailItems?: (Choice & { quantity: number; price: number })[];
  backfill?: Backfill;
  menu?: Omit<Item, "quantity">;
  addon?: Omit<Item, "quantity"> | null;
};
type ReceiptRow = { id: string; store_id: string; staff_id: string; registered_at: Date; sale_json: RegisterSale };
type StaffPortion = Choice & { total: number; customers: number };

type Search = Record<string, string | string[] | undefined>;
const first = (value: Search[string]) => Array.isArray(value) ? value[0] : value;
export function registerSaleDateKey(value: string | undefined) {
  if (!value || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T12:00:00+09:00");
  return Number.isFinite(date.getTime()) && formatJstDateKey(date) === value ? value : null;
}

export function formatRegisterSaleDateTime(date: Date, timeKnown = true) {
  return formatJstDateKey(date) + (timeKnown ? " " + formatJstTime(date) : "");
}

export function registerRetailTotal(sale: Pick<RegisterSale, "retailItems">) {
  return (sale.retailItems ?? []).reduce((sum, { price, quantity }) => sum + price * quantity, 0);
}

export function registerSalesFilters(params: Search, today = formatJstDateKey(new Date())) {
  const from = registerSaleDateKey(first(params.from)) ?? today.slice(0, 7) + "-01";
  const through = registerSaleDateKey(first(params.through)) ?? today;
  const start = getJstDayBounds(from).start;
  const end = getJstDayBounds(through).end;
  const rawPage = Number(first(params.page));
  return {
    from,
    through,
    start,
    end,
    store: first(params.store) || "",
    staff: first(params.staff) || "",
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1,
    validRange: start < end && end.getTime() - start.getTime() <= 366 * 86_400_000,
  };
}

export function describeRegisterReceipt(row: ReceiptRow) {
  const sale = row.sale_json;
  const items = sale.items ?? [
    ...(sale.menu ? [{ ...sale.menu, quantity: 1 }] : []),
    ...(sale.addon ? [{ ...sale.addon, quantity: 1, kind: "extra" as const }] : []),
  ];
  const customers = sale.customers ?? (sale.gender && sale.age ? [{ gender: sale.gender, age: sale.age }] : []);
  const customerCount = sale.customerCount ?? 1;
  const staff = new Map<string, StaffPortion>();
  const extras = items.find((item) => item.kind === "extra");
  if (customers[0]?.staffId) {
    for (const person of customers) {
      const id = person.staffId ?? row.staff_id;
      const label = person.staffName ?? sale.staffName ?? id;
      const line = staff.get(id) ?? { id, label, total: 0, customers: 0 };
      line.customers += 1;
      line.total += (items.find((item) => item.id === person.menuId)?.price ?? 0)
        + (extras?.price ?? 0) * (person.extraCount ?? 0);
      staff.set(id, line);
    }
  } else {
    staff.set(row.staff_id, { id: row.staff_id, label: sale.staffName ?? row.staff_id, total: sale.total, customers: customerCount });
  }
  return {
    id: row.id,
    store: { id: row.store_id, label: sale.storeName ?? row.store_id },
    time: row.registered_at,
    payment: sale.payment,
    total: sale.total,
    customerCount,
    staff: [...staff.values()],
    customers,
    items,
    retailItems: sale.retailItems ?? [],
    retailTotal: registerRetailTotal(sale),
    backfill: sale.backfill,
    status: sale.status ?? "active",
  };
}

type Totals = { total: number; customers: number; receipts: number };
type StaffTotal = Totals & { store: Choice; staff: Choice };
const emptyTotals = (): Totals => ({ total: 0, customers: 0, receipts: 0 });
function tally(totals: Totals, total: number, customers: number) {
  totals.total += total;
  totals.customers += customers;
  totals.receipts += 1;
}

export function summarizeRegisterReceipts(
  rows: ReceiptRow[],
  filters: Pick<ReturnType<typeof registerSalesFilters>, "store" | "staff" | "page">,
) {
  const totals = emptyTotals();
  const staffTotals = new Map<string, StaffTotal>();
  const storeTotals = new Map<string, Totals & Choice>();
  const paymentTotals = new Map(registerPayments.map((payment) => [payment, { ...emptyTotals(), retailTotal: 0 }]));
  const hourlyTotals = new Map<string | null, Totals>();
  const matched = [];
  for (const row of rows) {
    const receipt = describeRegisterReceipt(row);
    if (filters.store && receipt.store.id !== filters.store) continue;
    const selected = receipt.staff.filter(({ id }) => !filters.staff || id === filters.staff);
    if (!selected.length) continue;
    const total = filters.staff ? selected[0].total : receipt.total;
    const customers = filters.staff ? selected[0].customers : receipt.customerCount;
    matched.push({ receipt, total, customers });
    if (receipt.status !== "active") continue;
    tally(totals, total, customers);
    const hour = receipt.backfill?.timeKnown === false ? null : formatJstHour(receipt.time);
    const hourlyTotal = hourlyTotals.get(hour) ?? emptyTotals();
    tally(hourlyTotal, total, customers);
    hourlyTotals.set(hour, hourlyTotal);
    const payment = receipt.payment?.trim() || "決済方法不明";
    const paymentTotal = paymentTotals.get(payment) ?? { ...emptyTotals(), retailTotal: 0 };
    tally(paymentTotal, total, customers);
    if (!filters.staff) paymentTotal.retailTotal += receipt.retailTotal;
    paymentTotals.set(payment, paymentTotal);
    const shop = storeTotals.get(receipt.store.id) ?? { ...receipt.store, ...emptyTotals() };
    tally(shop, total, customers);
    storeTotals.set(shop.id, shop);
    for (const entry of selected) {
      const key = JSON.stringify([receipt.store.id, entry.id]);
      const staff = staffTotals.get(key) ?? {
        store: receipt.store,
        staff: { id: entry.id, label: entry.label },
        ...emptyTotals(),
      };
      tally(staff, entry.total, entry.customers);
      staffTotals.set(key, staff);
    }
  }
  const pageCount = Math.max(1, Math.ceil(matched.length / receiptPageSize));
  const page = Math.min(pageCount, filters.page);
  return {
    totals,
    hourlyTotals: [...hourlyTotals].sort(([a], [b]) => (a ?? "24").localeCompare(b ?? "24")).map(([hour, totals]) => ({ hour, ...totals })),
    paymentTotals: [...paymentTotals].map(([payment, totals]) => ({ payment, ...totals })),
    storeTotals: [...storeTotals.values()].sort((a, b) => b.total - a.total),
    staffTotals: [...staffTotals.values()].sort((a, b) => b.total - a.total),
    matches: matched.length,
    page,
    pageCount,
    receipts: matched.slice((page - 1) * receiptPageSize, page * receiptPageSize),
  };
}

export async function getRegisterSales(filters: ReturnType<typeof registerSalesFilters>) {
  const [accounts, roster] = await Promise.all([
    prisma.$queryRaw<{ account_id: string }[]>`
      SELECT DISTINCT account_id FROM neutral_register.sales LIMIT 2
    `,
    prisma.$queryRaw<Choice[]>`
      SELECT id, label FROM neutral_register.staff_directory
      ORDER BY display_order NULLS LAST, sort_order, id
    `,
  ]);
  if (accounts.length > 1) throw new Error("Multiple sales register accounts");
  const rows = filters.validRange && accounts[0] ? await prisma.$queryRaw<ReceiptRow[]>`
    SELECT id, store_id, staff_id, registered_at, sale_json
    FROM neutral_register.sales
    WHERE account_id = ${accounts[0].account_id}
      AND registered_at >= ${filters.start}
      AND registered_at < ${filters.end}
      ${filters.store ? Prisma.sql`AND store_id = ${filters.store}` : Prisma.empty}
    ORDER BY registered_at DESC, id DESC
    LIMIT ${receiptLimit + 1}
  ` : [];
  const stores = new Map(registerStores.map((store) => [store.id, store]));
  const staff = new Map(roster.map((person) => [person.id, person]));
  if (rows.length <= receiptLimit) {
    for (const row of rows) {
      if (!stores.has(row.store_id)) stores.set(row.store_id, { id: row.store_id, label: row.sale_json.storeName ?? row.store_id });
      for (const person of row.sale_json.customers ?? []) {
        if (person.staffId && !staff.has(person.staffId)) staff.set(person.staffId, { id: person.staffId, label: person.staffName ?? person.staffId });
      }
      if (!staff.has(row.staff_id)) staff.set(row.staff_id, { id: row.staff_id, label: row.sale_json.staffName ?? row.staff_id });
    }
  }
  return {
    stores: [...stores.values()],
    staff: [...staff.values()],
    tooMany: rows.length > receiptLimit,
    ...summarizeRegisterReceipts(rows.length > receiptLimit ? [] : rows, filters),
  };
}
