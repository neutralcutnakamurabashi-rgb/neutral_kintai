import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AdminShell } from "@/components/layout/admin-shell";
import { RegisterSaleCancelForm } from "@/components/admin/register-sale-cancel-form";
import { requireAdminSession } from "@/lib/admin/context";
import { getRegisterSaleForCancellation } from "@/lib/admin/register-sale-edit";
import { formatRegisterSaleDateTime } from "@/lib/admin/register-sales";
import { formatJstDateKey } from "@/lib/time/dates";
import { cancelRegisterSale } from "./actions";

export default async function RegisterSaleCancelPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") redirect("/admin");
  const { id } = await params;
  const sale = await getRegisterSaleForCancellation(id);
  if (!sale) notFound();
  const day = formatJstDateKey(sale.registeredAt);
  const list = "/admin/register-sales?" + new URLSearchParams({ from: day, through: day, store: sale.storeId });

  return (
    <AdminShell title="会計の取消確認">
      <div className="max-w-xl space-y-4">
        <Link href={list} className="text-sm underline">会計一覧に戻る</Link>
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
          <dt>店舗</dt><dd>{sale.storeName}</dd>
          <dt>会計日時</dt><dd>{formatRegisterSaleDateTime(sale.registeredAt, sale.backfill?.timeKnown)}</dd>
          <dt>金額</dt><dd>¥{sale.total.toLocaleString("ja-JP")}</dd>
          <dt>客数</dt><dd>{sale.customerCount}人</dd>
          <dt>決済方法</dt><dd>{sale.payment}</dd>
        </dl>
        <RegisterSaleCancelForm action={cancelRegisterSale.bind(null, id)} revision={sale.revision} />
      </div>
    </AdminShell>
  );
}
