import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { registerStores, type Choice, type RegisterSale } from "@/lib/admin/register-sales";

const receiptId = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const menus = [
  { id: "cut", label: "カット", price: 2800, kind: "base" },
  { id: "long", label: "ロング", price: 3100, kind: "base" },
  { id: "basic1300", label: "単品1300円メニュー", price: 1300, kind: "base" },
] as const;
const addon = { id: "extra1300", label: "追加1300円メニュー", price: 1300, kind: "extra" } as const;
const payments = ["現金", "PayPay", "Square"];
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
type SaleEdit = { storeId: string; payment: string; reason: string; revision: string; customers: CustomerDraft[] };

async function roster(db: Prisma.TransactionClient) {
  return db.$queryRaw<Choice[]>`
    SELECT id, label FROM neutral_register.staff_directory ORDER BY display_order NULLS LAST, sort_order, id
  `;
}

function saleRow(db: Prisma.TransactionClient, id: string, lock = false) {
  // Only the register's single owner account is eligible in the attendance app.
  return db.$queryRaw<SaleRow[]>`
    SELECT account_id, store_id, staff_id, registered_at, md5(sale_json::text) AS revision, sale_json
    FROM neutral_register.sales WHERE id = ${id}
    AND account_id = (SELECT MIN(account_id) FROM neutral_register.sales HAVING MIN(account_id) = MAX(account_id))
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
      payments: extraOption(asOptions(payments), sale.payment),
      staff, menus: menuChoices, genders: genderChoices, ages: ageChoices,
    },
  };
}

export async function getRegisterSaleForEdit(id: string) {
  if (!receiptId.test(id)) return null;
  const [[row], people] = await Promise.all([saleRow(prisma, id), roster(prisma)]);
  if (!row || (row.sale_json.status ?? "active") !== "active") return null;
  return { ...editModel(row, people), registeredAt: row.registered_at };
}

export function parseRegisterSaleEdit(form: FormData): SaleEdit | null {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const reason = value("reason");
  const revision = value("revision");
  const fields = ["staffId", "menuId", "gender", "age", "extraCount"].map((name) => form.getAll(name).map(String));
  const size = fields[0].length;
  if (!reason || reason.length > 500 || !/^[a-f0-9]{32}$/.test(revision)
    || fields.some((column) => column.length !== size)) return null;
  const customers = fields[0].map((staffId, i) => ({
    staffId, menuId: fields[1][i], gender: fields[2][i], age: fields[3][i], extraCount: Number(fields[4][i]),
  }));
  if (customers.some(({ extraCount }, i) => !/^\d+$/.test(fields[4][i]) || !Number.isSafeInteger(extraCount) || extraCount < 0)) return null;
  return { storeId: value("storeId"), payment: value("payment"), reason, revision, customers };
}

export function correctedRegisterSale(row: SaleRow, directory: Choice[], edit: SaleEdit) {
  const model = editModel(row, directory);
  const find = (items: Choice[], id: string) => items.find((item) => item.id === id);
  const store = find(model.fields.stores, edit.storeId);
  if (!store || !find(model.fields.payments, edit.payment)) return null;
  const base = { ...row.sale_json, storeId: store.id, storeName: store.label, payment: edit.payment };
  if (!model.editable) return edit.customers.length ? null : { sale: base, staffId: row.staff_id };
  if (!edit.customers.length) return null;

  const labels = new Map(model.fields.staff.map(({ id, label }) => [id, label]));
  const items = new Map([...menus, addon].map((item) => [item.id as string, { ...item }]));
  const originalLabels = new Map((row.sale_json.customers ?? []).map(({ staffId, staffName }) => [staffId, staffName]));
  const originalItems = row.sale_json.items ?? [];
  const quantities = new Map<string, number>();
  for (const customer of edit.customers) {
    if (!labels.has(customer.staffId) || !find(model.fields.menus, customer.menuId)
      || !find(model.fields.genders, customer.gender) || !find(model.fields.ages, customer.age)) return null;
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
  const customers = edit.customers.map((customer) => ({
    ...customer, staffName: originalLabels.get(customer.staffId) ?? labels.get(customer.staffId),
  }));
  return { sale: { ...base, customers, items: validItems, total, customerCount: customers.length }, staffId: customers[0].staffId };
}

export async function recordRegisterSaleEdit(db: Prisma.TransactionClient, id: string, actorId: string, edit: SaleEdit) {
  if (!receiptId.test(id)) return { error: "会計が見つかりません。" };
  const [before] = await saleRow(db, id, true);
  if (!before || (before.sale_json.status ?? "active") !== "active") return { error: "修正できる会計が見つかりません。" };
  if (before.revision !== edit.revision) return { error: "会計はすでに更新されています。再読み込みしてから修正してください。" };
  const corrected = correctedRegisterSale(before, await roster(db), edit);
  if (!corrected) return { error: "店舗・担当者・メニューと入力内容を確認してください。" };
  const after = JSON.stringify(corrected.sale);
  const updated = await db.$executeRaw`
    UPDATE neutral_register.sales SET store_id = ${corrected.sale.storeId}, staff_id = ${corrected.staffId}, sale_json = ${after}::jsonb
    WHERE account_id = ${before.account_id} AND id = ${id} AND sale_json IS DISTINCT FROM ${after}::jsonb
  `;
  if (!updated) return { error: "変更された項目がありません。" };
  await db.$executeRaw`
    INSERT INTO neutral_register.sale_corrections (account_id, sale_id, actor_id, reason, before_sale, after_sale)
    VALUES (${before.account_id}, ${id}, ${actorId}, ${edit.reason}, ${JSON.stringify(before.sale_json)}::jsonb, ${after}::jsonb)
  `;
  return { updatedAt: before.registered_at };
}
