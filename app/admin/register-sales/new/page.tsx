import Link from "next/link";

import { RegisterSaleEditForm } from "@/components/admin/register-sale-edit-form";
import { AdminShell } from "@/components/layout/admin-shell";
import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { registerSaleBackfillFields } from "@/lib/admin/register-sale-backfill";
import { registerSaleDirectory } from "@/lib/admin/register-sale-edit";
import { registerSaleDateKey } from "@/lib/admin/register-sales";
import { prisma } from "@/lib/prisma";
import { formatJstDateKey } from "@/lib/time/dates";

import { addRegisterSale } from "./actions";

export default async function RegisterSaleBackfillPage({
  searchParams,
}: { searchParams: Promise<{ day?: string; store?: string }> }) {
  const access = await requireRegisterSaleAccess();
  const params = await searchParams;
  const fields = registerSaleBackfillFields(await registerSaleDirectory(prisma));
  const today = formatJstDateKey(new Date());
  const day = registerSaleDateKey(params.day);
  const model = {
    storeId: access.store?.id ?? fields.stores.find(({ id }) => id === params.store)?.id ?? "",
    payment: "",
    customers: [{ staffId: "", menuId: "", age: "不明", gender: "不明", extraCount: 0 }],
    editable: true,
    fields,
  };

  return (
    <AdminShell title="会計を後日追加">
      <div className="max-w-4xl space-y-4">
        <Link href="/admin/register-sales" className="text-sm underline">会計一覧に戻る</Link>
        <RegisterSaleEditForm action={addRegisterSale.bind(null, crypto.randomUUID())} model={model} fixedStore={access.store?.label}
          backfill={{ day: day && day <= today ? day : "", today, retail: fields.retail, menus: fields.menus, addonPrice: fields.addon.price }} />
      </div>
    </AdminShell>
  );
}
