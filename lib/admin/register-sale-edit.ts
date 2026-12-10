import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getPendingSaleRequestReason, resolveSaleRequest } from "@/lib/admin/register-sale-requests";
import { registerPayments, registerStores, type Choice, type RegisterSale } from "@/lib/admin/register-sales";

const receiptId = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const menus = [
  { id: "cut", label: "カット", price: 2800, kind: "base" },
  { id: "long", label: "ロング", price: 3100, kind: "base" },
  { id: "basic1300", label: "単品1300円メニュー", price: 1300, kind: "base" },
] as const;
const addon = { id: "extra1300", label: "追加1300円メニュー", price: 1300, kind: "extra" } as const;
const ages = ["小学生以下", "10代", "20代", "30代", "40代", "50代", "60代", "70代以上"];
const genders = ["男性", "女性"];
const asOptions = (values: string[]) => values.map((id) => ({ id, label: id }));
const extraOption = (options: Choice[], id: string, label = id) =>
  id && !options.some((item) => item.id === id) ? [...options, { id, label }] : options;

type SaleRow = {
  account_id: string;
  store_id: string;
  staff_id: string;
  registered_at: Date;
  revision: string;
  sale_json: RegisterSale;
};
type CustomerDraft = { staffId: string; menuId: string; gender: string; age: string; extraCount: number };
type SaleChange = { reason: string; revision: string };
type SaleDetails = { storeId: string; payment: string; customers: CustomerDraft[] };
type SaleEdit = SaleChange & SaleDetails;

export async function registerSaleDirectory(db: Prisma.TransactionClient) {
  return db.$queryRaw<Choice[]>`
    SELECT id, label FROM neutral_register.staff_directory ORDER BY display_order NULLS LAST, sort_order, id
  `;
}

export function registerSaleFields(staff: Choice[]) {
  return {
    stores: registerStores,
    payments: asOptions(registerPayments),
    staff,
    menus: [...menus],
    addon,
    genders: asOptions(genders),
    ages: asOptions(ages),
  };
}

function saleRow(db: Prisma.TransactionClient, id: string, lock = false, allowedStore?: string) {
  // Only the register's single owner account is eligible in the attendance app.
  return db.$queryRaw<SaleRow[]>`
    SELECT account_id, store_id, staff_id, registered_at, md5(sale_json::text) AS revision, sale_json
    FROM neutral_register.sales WHERE id = ${id}
    AND account_id = (SELECT MIN(account_id) FROM neutral_register.sales HAVING MIN(account_id) = MAX(account_id))
    ${allowedStore ? Prisma.sql`AND store_id = ${allowedStore}` : Prisma.empty}
    ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}
  `;
}

function editModel(row: SaleRow, directory: Choice[]) {
  const sale = row.sale_json;
  const editable = Boolean(sale.customers?.length && sale.customers.every((customer) => customer.staffId && customer.menuId));
  const customers = editable ? (sale.customers ?? []).map((person) => ({
    staffId: person.staffId ?? "", menuId: person.menuId ?? "", gender: person.gender, age: person.age,
    extraCount: person.extraCount ?? 0,
  })) : [];
  let staff = directory;
  let menuChoices: Choice[] = [...menus];
  let genderChoices = asOptions(genders);
  let ageChoices = asOptions(ages);
  for (const person of sale.customers ?? []) {
    if (person.staffId) staff = extraOption(staff, person.staffId, person.staffName);
    if (person.menuId) menuChoices = extraOption(menuChoices, person.menuId, sale.items?.find((item) => item.id === person.menuId)?.label);
    genderChoices = extraOption(genderChoices, person.gender);
    ageChoices = extraOption(ageChoices, person.age);
  }
  return {
    storeId: row.store_id, payment: sale.payment, revision: row.revision, customers, editable, total: sale.total,
    fields: {
      stores: extraOption(registerStores, row.store_id, sale.storeName),
      payments: extraOption(asOptions(registerPayments), sale.payment),
      staff, menus: menuChoices, genders: genderChoices, ages: ageChoices,
    },
  };
}

export async function getRegisterSaleForEdit(id: string, allowedStore?: string, requestId?: string) {
  if (!receiptId.test(id)) return null;
  const [[row], people] = await Promise.all([saleRow(prisma, id, false, allowedStore), registerSaleDirectory(prisma)]);
  if (!row || (row.sale_json.status ?? "active") !== "active") return null;
  const pendingRequest = requestId ? await getPendingSaleRequestReason(requestId, row.account_id, id) : null;
  return { ...editModel(row, people), registeredAt: row.registered_at, backfill: row.sale_json.backfill, pendingRequest };
}

export async function getRegisterSaleForCancellation(id: string) {
  if (!receiptId.test(id)) return null;
  const [row] = await saleRow(prisma, id);
  if (!row || (row.sale_json.status ?? "active") !== "active") return null;
  return {
    revision: row.revision,
    registeredAt: row.registered_at,
    backfill: row.sale_json.backfill,
    storeId: row.store_id,
    storeName: registerStores.find(({ id }) => id === row.store_id)?.label ?? row.sale_json.storeName ?? row.store_id,
    total: row.sale_json.total,
    customerCount: row.sale_json.customerCount ?? 1,
    payment: row.sale_json.payment,
  };
}

export function parseRegisterSaleReason(form: FormData) {
  const value = form.get("reason");
  if (typeof value !== "string") return null;
  const reason = value.replace(/\r\n/g, "\n").trim();
  return reason && reason.length <= 500 ? reason : null;
}

export function parseRegisterSaleChange(form: FormData): SaleChange | null {
  const reason = parseRegisterSaleReason(form);
  const revision = form.get("revision");
  if (!reason || typeof revision !== "string" || !/^[a-f0-9]{32}$/.test(revision.trim())) return null;
  return { reason, revision: revision.trim() };
}

export function parseRegisterSaleEdit(form: FormData): SaleEdit | null {
  const change = parseRegisterSaleChange(form);
  const details = parseRegisterSaleDetails(form);
  return change && details ? { ...change, ...details } : null;
}

export function parseRegisterSaleDetails(form: FormData): SaleDetails | null {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const fields = ["staffId", "menuId", "gender", "age", "extraCount"].map((name) => form.getAll(name).map(String));
  const size = fields[0].length;
  if (fields.some((column) => column.length !== size)) return null;
  const customers = fields[0].map((staffId, i) => ({
    staffId, menuId: fields[1][i], gender: fields[2][i], age: fields[3][i], extraCount: Number(fields[4][i]),
  }));
  if (customers.some(({ extraCount }, i) => !/^\d+$/.test(fields[4][i]) || !Number.isSafeInteger(extraCount) || extraCount < 0)) return null;
  return { storeId: value("storeId"), payment: value("payment"), customers };
}

const find = (items: Choice[], id: string) => items.find((item) => item.id === id);

export function correctedRegisterSale(row: SaleRow, directory: Choice[], edit: SaleEdit) {
  const model = editModel(row, directory);
  const store = find(model.fields.stores, edit.storeId);
  if (!store || !find(model.fields.payments, edit.payment)) return null;
  const base = { ...row.sale_json, storeId: store.id, storeName: store.label, payment: edit.payment };
  if (!model.editable) return edit.customers.length ? null : { sale: base, staffId: row.staff_id };
  if (!edit.customers.length) return null;
  const corrected = buildRegisterSale(base, model.fields, edit.customers);
  return corrected && { ...corrected, staffId: edit.customers[0].staffId };
}

export function buildRegisterSale(
  base: RegisterSale, fields: { staff: Choice[]; menus: Choice[]; genders: Choice[]; ages: Choice[] },
  drafts: CustomerDraft[],
) {
  const labels = new Map(fields.staff.map(({ id, label }) => [id, label]));
  const items = new Map([...menus, addon].map((item) => [item.id as string, { ...item }]));
  const originalLabels = new Map((base.customers ?? []).map(({ staffId, staffName }) => [staffId, staffName]));
  const originalItems = base.items ?? [];
  const quantities = new Map<string, number>();
  for (const customer of drafts) {
    if (!labels.has(customer.staffId) || !find(fields.menus, customer.menuId)
      || !find(fields.genders, customer.gender) || !find(fields.ages, customer.age)) return null;
    quantities.set(customer.menuId, (quantities.get(customer.menuId) ?? 0) + 1);
    if (customer.extraCount) quantities.set(addon.id, (quantities.get(addon.id) ?? 0) + customer.extraCount);
  }
  const correctedItems = [...quantities].map(([id, quantity]) => {
    const item = originalItems.find((original) => original.id === id) ?? items.get(id);
    if (!item) return null;
    return { ...item, quantity, kind: id === addon.id ? "extra" as const : "base" as const };
  });
  if (correctedItems.some((item) => !item)) return null;
  const validItems = correctedItems.filter((item) => item !== null);
  const total = validItems.reduce((sum, item) => sum + item.quantity * item.price, 0);
  if (!Number.isSafeInteger(total) || total < 0) return null;
  const customers = drafts.map((customer) => ({
    ...customer, staffName: originalLabels.get(customer.staffId) ?? labels.get(customer.staffId),
  }));
  return { sale: { ...base, customers, items: validItems, total, customerCount: customers.length } };
}

export async function recordRegisterSaleEdit(
  db: Prisma.TransactionClient, id: string, actorId: string, edit: SaleEdit,
  { allowedStore, requestId }: { allowedStore?: string; requestId?: string },
) {
  if (!receiptId.test(id)) return { error: "会計が見つかりません。" };
  if (allowedStore && edit.storeId !== allowedStore) return { error: "会計の店舗変更はオーナーに依頼してください。" };
  const [before] = await saleRow(db, id, true, allowedStore);
  if (!before || (before.sale_json.status ?? "active") !== "active") return { error: "修正できる会計が見つかりません。" };
  if (before.revision !== edit.revision) return { error: "会計はすでに更新されています。再読み込みしてから修正してください。" };
  const corrected = correctedRegisterSale(before, await registerSaleDirectory(db), edit);
  if (!corrected) return { error: "店舗・担当者・メニューと入力内容を確認してください。" };
  const after = JSON.stringify(corrected.sale);
  const updated = await db.$executeRaw`
    UPDATE neutral_register.sales SET store_id = ${corrected.sale.storeId}, staff_id = ${corrected.staffId}, sale_json = ${after}::jsonb
    WHERE account_id = ${before.account_id} AND id = ${id} AND sale_json IS DISTINCT FROM ${after}::jsonb
  `;
  if (!updated) return { error: "変更された項目がありません。" };
  await recordSaleChange(db, id, actorId, edit.reason, before, after);
  if (requestId) {
    await resolveSaleRequest(requestId, actorId, { sale: { accountId: before.account_id, id } }, db);
  }
  return { updatedAt: before.registered_at };
}

async function recordSaleChange(db: Prisma.TransactionClient, id: string, actorId: string, reason: string, before: SaleRow, after: string) {
  await db.$executeRaw`
    INSERT INTO neutral_register.sale_corrections (account_id, sale_id, actor_id, reason, before_sale, after_sale)
    VALUES (${before.account_id}, ${id}, ${actorId}, ${reason}, ${JSON.stringify(before.sale_json)}::jsonb, ${after}::jsonb)
  `;
}

export async function recordRegisterSaleCancellation(
  db: Prisma.TransactionClient, id: string, actorId: string, change: SaleChange,
): Promise<{ error: string } | { registeredAt: Date; storeId: string }> {
  if (!receiptId.test(id)) return { error: "会計が見つかりません。" };
  const [before] = await saleRow(db, id, true);
  if (!before) return { error: "会計が見つかりません。" };
  if ((before.sale_json.status ?? "active") !== "active") return { error: "この会計はすでに取り消されています。" };
  if (before.revision !== change.revision) return { error: "会計が更新されています。再読み込みしてから取り消してください。" };

  const after = await db.$queryRaw<{ sale_json: string }[]>`
    UPDATE neutral_register.sales SET sale_json = sale_json || jsonb_build_object('status', 'cancelled')
    WHERE account_id = ${before.account_id} AND id = ${id}
    RETURNING sale_json::text AS sale_json
  `;
  if (after.length !== 1) throw new Error("Unable to update register sale status");
  await recordSaleChange(db, id, actorId, change.reason, before, after[0].sale_json);
  return { registeredAt: before.registered_at, storeId: before.store_id };
}
