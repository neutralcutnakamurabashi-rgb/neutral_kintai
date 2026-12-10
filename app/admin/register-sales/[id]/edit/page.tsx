import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminShell } from "@/components/layout/admin-shell";
import { RegisterSaleEditForm } from "@/components/admin/register-sale-edit-form";
import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { getRegisterSaleForEdit } from "@/lib/admin/register-sale-edit";
import { formatRegisterSaleDateTime } from "@/lib/admin/register-sales";
import { formatJstDateKey } from "@/lib/time/dates";
import { saveRegisterSale } from "./actions";

export default async function RegisterSaleEditPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ request?: string | string[] }>;
}) {
  const access = await requireRegisterSaleAccess();
  const [{ id }, { request }] = await Promise.all([params, searchParams]);
  const data = await getRegisterSaleForEdit(id, access.store?.id, typeof request === "string" ? request : undefined);
  if (!data) notFound();
  const { registeredAt, revision, backfill, pendingRequest, ...model } = data;
  const day = formatJstDateKey(registeredAt);
  const list = "/admin/register-sales?" + new URLSearchParams({ from: day, through: day });

  return (
    <AdminShell title="会計を修正">
      <div className="max-w-4xl space-y-4">
        <Link href={list} className="text-sm underline">会計一覧に戻る</Link>
        <p className="text-sm">会計日時 {formatRegisterSaleDateTime(registeredAt, backfill?.timeKnown)} · 修正前の金額 ¥{data.total.toLocaleString("ja-JP")}</p>
        <RegisterSaleEditForm
          key={pendingRequest?.id ?? id}
          action={saveRegisterSale.bind(null, id, pendingRequest?.id)}
          model={model}
          fixedStore={access.store?.label}
          revision={revision}
          requestedReason={pendingRequest?.reason}
        />
      </div>
    </AdminShell>
  );
}
