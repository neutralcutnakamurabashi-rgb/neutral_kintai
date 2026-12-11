import { Prisma } from "@prisma/client";

import { usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { getJstDayBounds } from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";
import { getPendingSaleRequestReason, resolveSaleRequest } from "@/lib/admin/register-sale-requests";
import { registerPayments, registerRetailTotal, registerStores, type Choice, type RegisterSale } from "@/lib/admin/register-sales";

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
  const [pendingRequest, history] = await Promise.all([
    requestId ? getPendingSaleRequestReason(requestId, row.account_id, id) : null,
    prisma.$queryRaw<{
      id: bigint; actor: string; reason: string; correctedAt: Date; before: RegisterSale; after: RegisterSale;
    }[]>`
      SELECT c.id, COALESCE(e.name, ue.name, u.email, c.actor_id) AS actor, c.reason,
        c.corrected_at AS "correctedAt", c.before_sale AS "before", c.after_sale AS "after"
      FROM neutral_register.sale_corrections c
      LEFT JOIN public.employees e ON e.id = c.actor_id
      LEFT JOIN public.users u ON u.id = c.actor_id
      LEFT JOIN public.employees ue ON ue.id = u.employee_id
      WHERE c.account_id = ${row.account_id} AND c.sale_id = ${id}
      ORDER BY c.corrected_at DESC, c.id DESC
    `,
  ]);
  return { ...editModel(row, people), registeredAt: row.registered_at, backfill: row.sale_json.backfill, pendingRequest, history };
}

type EmployeeScope = { id: string; day: string };
type EmployeeCustomerDraft = Omit<CustomerDraft, "staffId"> & { index: number | null };
export type EmployeeSaleEdit = SaleChange & { payment: string; customers: EmployeeCustomerDraft[] };

function employeeEditModel(row: SaleRow | undefined, employee: EmployeeScope, now: Date) {
  const { start, end } = getJstDayBounds(employee.day);
  if (!row || (row.sale_json.status ?? "active") !== "active" || !usesRegisterSales(employee.day, row.store_id)
    || row.registered_at < start || row.registered_at >= end || now < start || now >= end) return null;
  const model = editModel(row, []);
  const customers = model.customers.flatMap(({ staffId, ...customer }, index) =>
    staffId === employee.id ? [{ ...customer, index }] : []);
  if (model.editable ? !customers.length
    : row.staff_id !== employee.id || row.sale_json.customers?.some(({ staffId }) => staffId)) return null;
  return {
    revision: model.revision,
    payment: model.payment,
    canEditPayment: !model.editable || customers.length === model.customers.length,
    customers,
    fields: { payments: model.fields.payments, menus: model.fields.menus, genders: model.fields.genders, ages: model.fields.ages },
  };
}

export type EmployeeSaleEditModel = NonNullable<ReturnType<typeof employeeEditModel>>;

export async function getEmployeeRegisterSaleForEdit(id: string, employee: EmployeeScope) {
  if (!receiptId.test(id)) return null;
  const [row] = await saleRow(prisma, id);
  return employeeEditModel(row, employee, new Date());
}

export function parseEmployeeSaleEdit(value: unknown): EmployeeSaleEdit | null {
  if (typeof value !== "object" || value === null) return null;
  const { reason, revision, payment, customers } = value as Record<string, unknown>;
  if (typeof reason !== "string" || typeof revision !== "string" || typeof payment !== "string"
    || !Array.isArray(customers)) return null;
  const form = new FormData();
  form.set("reason", reason);
  form.set("revision", revision);
  const change = parseRegisterSaleChange(form);
  if (!change) return null;
  const drafts: EmployeeCustomerDraft[] = [];
  for (const customer of customers) {
    if (typeof customer !== "object" || customer === null) return null;
    const { index, menuId, gender, age, extraCount } = customer as Record<string, unknown>;
    if (!(index === null || (typeof index === "number" && Number.isSafeInteger(index) && index >= 0))
      || typeof menuId !== "string" || typeof gender !== "string" || typeof age !== "string"
      || typeof extraCount !== "number" || !Number.isSafeInteger(extraCount) || extraCount < 0) return null;
    drafts.push({ index, menuId, gender, age, extraCount });
  }
  return { ...change, payment, customers: drafts };
}

export async function recordEmployeeRegisterSaleEdit(
  db: Prisma.TransactionClient, id: string, employee: EmployeeScope, edit: EmployeeSaleEdit,
) {
  const [before] = receiptId.test(id) ? await saleRow(db, id, true) : [];
  const model = employeeEditModel(before, employee, new Date());
  if (!before || !model) return { error: "本人が担当した本日の会計のみ修正できます。", status: 403 };
  if (model.revision !== edit.revision) return { error: "会計が更新されました。画面を開き直してください。", status: 409 };
  if (!find(model.fields.payments, edit.payment) || (!model.canEditPayment && edit.payment !== model.payment)) {
    return { error: "共同会計の決済方法は修正依頼を送ってください。", status: 400 };
  }

  let sale = { ...before.sale_json, payment: edit.payment };
  const original = sale.customers ?? [];
  let staffId = before.staff_id;
  if (model.customers.length) {
    const ownIndexes = new Set(model.customers.map(({ index }) => index));
    const replacements = new Map<number, NonNullable<RegisterSale["customers"]>[number]>();
    const additions: NonNullable<RegisterSale["customers"]> = [];
    const staffName = original[model.customers[0].index].staffName;
    if (!edit.customers.length) return { error: "自分の担当明細をすべて減らす場合は修正依頼を送ってください。", status: 400 };
    for (const { index, ...draft } of edit.customers) {
      if (index === null) {
        additions.push({ ...draft, staffId: employee.id, staffName });
      } else {
        if (!ownIndexes.has(index) || replacements.has(index)) return { error: "自分の担当明細のみ修正できます。", status: 403 };
        replacements.set(index, { ...original[index], ...draft });
      }
    }
    const customers = original.flatMap((customer, index) => {
      if (!ownIndexes.has(index)) return [customer];
      const replacement = replacements.get(index);
      return replacement ? [replacement] : [];
    }).concat(additions);

    const originalDrafts = model.customers.map(({ index, menuId, gender, age, extraCount }) =>
      [index, menuId, gender, age, extraCount]);
    const submittedDrafts = edit.customers.map(({ index, menuId, gender, age, extraCount }) =>
      [index, menuId, gender, age, extraCount]);
    if (JSON.stringify(originalDrafts) !== JSON.stringify(submittedDrafts)) {
      const fields = editModel(before, []).fields;
      const rebuilt = buildRegisterSale(sale, fields, customers.map((customer) => ({
        staffId: customer.staffId ?? "", menuId: customer.menuId ?? "", gender: customer.gender,
        age: customer.age, extraCount: customer.extraCount ?? 0,
      })));
      if (!rebuilt || rebuilt.sale.total + registerRetailTotal(sale) > 2_147_483_647) {
        return { error: "メニュー・性別・年代と追加数を確認してください。", status: 400 };
      }
      sale = { ...rebuilt.sale, customers };
      staffId = customers[0].staffId ?? staffId;
    }
  } else if (edit.customers.length) {
    return { error: "変更できる項目を確認してください。", status: 400 };
  }

  const { end } = getJstDayBounds(employee.day);
  const updated = await saveRegisterSaleChange(db, id, employee.id, edit.reason, before, { sale, staffId, storeId: before.store_id }, end);
  if (!updated) {
    if (new Date() >= end) return { error: "当日の修正期限を過ぎました。修正依頼を送ってください。", status: 403 };
    return { error: "変更された項目がありません。", status: 400 };
  }
  return { updatedAt: before.registered_at };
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
  if (customers.some(({ extraCount }, i) => !/^\d+$/.test(fields[4][i]) || typeof extraCount !== "number" || !Number.isSafeInteger(extraCount) || extraCount < 0)) return null;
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
  const updated = await saveRegisterSaleChange(db, id, actorId, edit.reason, before, { ...corrected, storeId: edit.storeId });
  if (!updated) return { error: "変更された項目がありません。" };
  if (requestId) {
    await resolveSaleRequest(requestId, actorId, { sale: { accountId: before.account_id, id } }, db);
  }
  return { updatedAt: before.registered_at };
}

async function saveRegisterSaleChange(
  db: Prisma.TransactionClient, id: string, actorId: string, reason: string,
  before: SaleRow, { sale, staffId, storeId }: { sale: RegisterSale; staffId: string; storeId: string }, deadline?: Date,
) {
  const after = JSON.stringify(sale);
  const updated = await db.$executeRaw`
    UPDATE neutral_register.sales SET store_id = ${storeId}, staff_id = ${staffId}, sale_json = ${after}::jsonb
    WHERE account_id = ${before.account_id} AND id = ${id} AND sale_json IS DISTINCT FROM ${after}::jsonb
    ${deadline ? Prisma.sql`AND clock_timestamp() < ${deadline}` : Prisma.empty}
  `;
  if (updated) await recordSaleChange(db, id, actorId, reason, before, after);
  return updated;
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
