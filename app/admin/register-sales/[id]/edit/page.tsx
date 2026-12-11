import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminShell } from "@/components/layout/admin-shell";
import { RegisterSaleEditForm } from "@/components/admin/register-sale-edit-form";
import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { getRegisterSaleForEdit } from "@/lib/admin/register-sale-edit";
import { formatSalesYen } from "@/lib/sales/format";
import { formatRegisterSaleDateTime, type RegisterSale } from "@/lib/admin/register-sales";
import { formatJstDateKey } from "@/lib/time/dates";
import { saveRegisterSale } from "./actions";

function SaleHistorySnapshot({ label, sale }: { label: string; sale: RegisterSale }) {
  return (
    <div className="space-y-1 rounded-lg bg-muted p-3">
      <p className="font-medium">{label}</p>
      <p>{[sale.storeName ?? sale.storeId, sale.payment, formatSalesYen(sale.total), `${sale.customerCount ?? 1}人`].filter(Boolean).join(" · ")}</p>
      {!!sale.customers?.length && (
        <ul className="space-y-1">
          {sale.customers.map((person, index) => (
            <li key={index}>
              {[person.staffName ?? person.staffId, sale.items?.find(({ id }) => id === person.menuId)?.label ?? person.menuId,
                person.extraCount ? `追加 ${person.extraCount}件` : null, person.gender, person.age].filter(Boolean).join(" · ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function RegisterSaleEditPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ request?: string | string[] }>;
}) {
  const access = await requireRegisterSaleAccess();
  const [{ id }, { request }] = await Promise.all([params, searchParams]);
  const data = await getRegisterSaleForEdit(id, access.store?.id, typeof request === "string" ? request : undefined);
  if (!data) notFound();
  const { registeredAt, revision, backfill, pendingRequest, history, ...model } = data;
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
        {history.length > 0 && (
          <section aria-labelledby="register-sale-history" className="space-y-3 border-t pt-4">
            <h2 id="register-sale-history" className="text-lg font-semibold">修正履歴</h2>
            <ul className="space-y-3">
              {history.map((entry) => (
                <li key={entry.id.toString()} className="space-y-2 rounded-lg border p-3 text-sm">
                  <p>{formatRegisterSaleDateTime(entry.correctedAt)} · {entry.actor}</p>
                  <p className="whitespace-pre-wrap break-words">{entry.reason}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <SaleHistorySnapshot label="変更前" sale={entry.before} />
                    <SaleHistorySnapshot label="変更後" sale={entry.after} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AdminShell>
  );
}
