import Link from "next/link";

import { AdminShell, DataTable, SectionBlock, StatCard } from "@/components/layout/admin-shell";
import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { getPendingSaleRequests } from "@/lib/admin/register-sale-requests";
import { registerSalesCutover, sakuradaiSalesCutover } from "@/lib/sales/register-sales-cutover";
import { formatRegisterSaleDateTime, getRegisterSales, registerSalesFilters } from "@/lib/admin/register-sales";
import { formatJstDateKey, formatJstTime } from "@/lib/time/dates";

import { closeSaleRequest } from "./request-actions";

const registerUrl = "https://neutral-sales-prototype.neutral-5856.chatgpt.site/";
const fieldClass = "min-h-10 rounded-md border border-input bg-background px-2 text-sm";
const linkClass = "rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-muted";
const yen = (value: number) => "¥" + value.toLocaleString("ja-JP");
const count = (value: number, unit: string) => value.toLocaleString("ja-JP") + unit;
const statusLabels: Record<string, string> = { active: "登録済み", cancelled: "取消", canceled: "取消", voided: "取消" };

export default async function RegisterSalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await requireRegisterSaleAccess();

  const params = await searchParams;
  const filters = registerSalesFilters(access.store ? { ...params, store: access.store.id } : params);
  const cutover = registerSalesCutover();
  const sakuradaiCutover = sakuradaiSalesCutover();
  const [data, requests] = await Promise.all([getRegisterSales(filters).catch((error: unknown) => {
    console.error("Unable to load register sales", error instanceof Error ? error.name : "Unknown");
    return null;
  }), cutover ? getPendingSaleRequests(access.store?.id).catch(() => null) : []]);
  const formValue = (value: string, options: { id: string }[]) =>
    options.some(({ id }) => id === value) ? value : "";
  const pageHref = (page: number) => "/admin/register-sales?" + new URLSearchParams({
    from: filters.from, through: filters.through, store: filters.store, staff: filters.staff, page: String(page),
  });
  const addHref = "/admin/register-sales/new?" + new URLSearchParams({
    day: filters.from === filters.through ? filters.from : "", store: filters.store,
  });
  const added = typeof params.added === "string" && /^[\da-f-]{36}$/i.test(params.added) ? params.added : null;

  return (
    <AdminShell
      title="売上登録管理"
      periodLabel={`${filters.from} 〜 ${filters.through}`}
      actions={
        <>
          <Link href={addHref} className={linkClass}>会計を後日追加</Link>
          <Link href={registerUrl} target="_blank" rel="noreferrer" className={linkClass}>売上登録を開く</Link>
          {access.role === "OWNER" && <Link href={registerUrl + "device-admin"} target="_blank" rel="noreferrer" className={linkClass}>端末設定</Link>}
        </>
      }
    >
      <div className="space-y-6">
        {added && <p role="status" className="rounded-xl bg-card p-3 text-sm">
          会計を追加しました。 <Link href={`/admin/register-sales/${added}/edit`} className="underline">追加した会計を開く</Link>
        </p>}
        {params.saved === "1" && <p role="status" className="rounded-xl bg-card p-3 text-sm">会計を修正しました。</p>}
        {params.cancelled === "1" && <p role="status" className="rounded-xl bg-card p-3 text-sm">会計を取り消しました。売上・客数の集計に反映済みです。</p>}
        {cutover && formatJstDateKey(new Date()) < cutover && (
          <p className="rounded-xl bg-card p-3 text-sm">桜台店を除き、退勤時の売上・客数の自動集計は {cutover} から始まります。</p>
        )}
        {cutover && (!access.store || access.store.id === "sakuradai") && (
          <p className="rounded-xl bg-card p-3 text-sm">
            {sakuradaiCutover
              ? `桜台店の退勤時の売上・客数は ${sakuradaiCutover > cutover ? sakuradaiCutover : cutover} 分から自動集計します。`
              : "桜台店の退勤時売上は、売上登録アプリの運用を始めるまで手入力です。"}
          </p>
        )}
        {cutover && requests?.length === 0 && (
          <SectionBlock title="会計の修正依頼"><p className="text-sm text-muted-foreground">未対応の依頼はありません。</p></SectionBlock>
        )}
        {requests === null ? <p role="alert" className="text-sm text-destructive">修正依頼を取得できませんでした。再読み込みしてください。</p> : requests.length > 0 && (
          <SectionBlock title={`会計の修正依頼（${requests.length}件）`}>
            <DataTable headers={["依頼者", "対象会計", "依頼内容", "操作"]} rows={requests.map((request) => {
              const receipt = `/admin/register-sales/${encodeURIComponent(request.saleId)}`;
              return [
                <div key="staff">{request.employeeName}<br /><span className="text-xs text-muted-foreground">
                  {formatJstDateKey(request.requestedAt)} {formatJstTime(request.requestedAt)}
                </span></div>,
                <div key="sale" className="min-w-36">
                  {request.storeName}・{yen(request.amount)}<br />{formatRegisterSaleDateTime(request.registeredAt, request.timeKnown)}
                </div>,
                <p key="reason" className="whitespace-pre-wrap break-words">{request.reason}</p>,
                <div key="actions" className="flex flex-wrap gap-2">
                  {request.status === "active" ? (
                    <>
                      <Link className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                        href={receipt + "/edit?" + new URLSearchParams({ request: request.id })}>修正</Link>
                      {access.role === "OWNER" && <Link className={linkClass + " text-destructive"} href={receipt + "/cancel"}>取消</Link>}
                    </>
                  ) : <span className="px-1 py-2 text-sm">取消済み</span>}
                  <form action={closeSaleRequest.bind(null, request.id)}>
                    <button className="px-2 py-2 text-sm text-muted-foreground underline hover:text-foreground" type="submit">修正せずに閉じる</button>
                  </form>
                </div>,
              ];
            })} />
          </SectionBlock>
        )}
        <form action="/admin/register-sales" method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <label className="grid gap-1 text-sm">開始日<input type="date" name="from" required defaultValue={filters.from} className={fieldClass} /></label>
          <label className="grid gap-1 text-sm">終了日<input type="date" name="through" required defaultValue={filters.through} className={fieldClass} /></label>
          {access.store ? (
            <p className="grid gap-1 text-sm">店舗<span className={fieldClass + " flex items-center"}>{access.store.label}</span></p>
          ) : (
            <label className="grid gap-1 text-sm">店舗
              <select name="store" defaultValue={formValue(filters.store, data?.stores ?? [])} className={fieldClass}>
                <option value="">全店舗</option>
                {data?.stores.map((store) => <option key={store.id} value={store.id}>{store.label}</option>)}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-sm">担当者
            <select name="staff" defaultValue={formValue(filters.staff, data?.staff ?? [])} className={fieldClass}>
              <option value="">全担当者</option>
              {data?.staff.map((staff) => <option key={staff.id} value={staff.id}>{staff.label}</option>)}
            </select>
          </label>
          <button type="submit" className="min-h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">表示</button>
        </form>

        {!filters.validRange ? <p role="alert">開始日から終了日までを、366日以内で指定してください。</p>
          : !data ? <p role="alert">売上登録データを取得できませんでした。時間をおいて再読み込みしてください。</p>
          : data.tooMany ? <p role="alert">対象の会計が多いため、期間を短くするか店舗を選択してください。</p>
          : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label={filters.staff ? "担当分売上" : "売上合計"} value={yen(data.totals.total)} />
                <StatCard label="客数" value={count(data.totals.customers, "人")} />
                <StatCard label="会計件数" value={count(data.totals.receipts, "件")} />
              </div>
              <SectionBlock title="決済方法別の集計">
                <DataTable headers={["決済方法", filters.staff ? "担当分売上" : "施術売上", ...(!filters.staff ? ["店販込み"] : []), "会計件数"]} rows={data.paymentTotals.map((entry) => [
                  entry.payment, yen(entry.total), ...(!filters.staff ? [yen(entry.total + entry.retailTotal)] : []), count(entry.receipts, "件"),
                ])} />
              </SectionBlock>
              <SectionBlock title="時間帯別の売上・客数">
                <p className="text-sm text-muted-foreground">会計時刻（日本時間）で1時間ごとに集計します。後日追加で時刻が未入力の会計は「時刻不明」に集計します。</p>
                {data.hourlyTotals.length ? (
                  <DataTable headers={["時間帯", filters.staff ? "担当分売上" : "売上", filters.staff ? "担当客数" : "客数"]}
                    rows={data.hourlyTotals.map(({ hour, total, customers }) => [
                      hour === null ? "時刻不明" : `${hour}:00〜${hour}:59`, yen(total), count(customers, "人"),
                    ])} />
                ) : <p className="text-sm text-muted-foreground">選択した条件の集計対象はありません。</p>}
              </SectionBlock>
              {data.matches ? (
                <>
                  <SectionBlock title="店舗別の集計">
                    <DataTable headers={["店舗", "売上", "客数", "会計件数"]} rows={data.storeTotals.map((store) => [
                      store.label, yen(store.total), count(store.customers, "人"), count(store.receipts, "件"),
                    ])} />
                  </SectionBlock>
                  <SectionBlock title="店舗・担当者別の集計">
                    <DataTable headers={["店舗", "担当者", "担当分売上", "担当客数", "関わった会計"]} rows={data.staffTotals.map((entry) => [
                      entry.store.label, entry.staff.label, yen(entry.total), count(entry.customers, "人"), count(entry.receipts, "件"),
                    ])} />
                  </SectionBlock>
                  <SectionBlock title="会計明細">
                    <p className="text-sm text-muted-foreground">会計日時は日本時間です。複数の担当者がいる会計は、会計全体と担当分を表示します。</p>
                    <DataTable headers={["会計日時", "店舗", "担当者", "メニュー・追加", "性別・年代", "決済", "金額", "客数・状態", "操作"]} rows={data.receipts.map(({ receipt, total, customers }) => [
                      <div key="time" className="whitespace-nowrap">
                        {formatRegisterSaleDateTime(receipt.time, receipt.backfill?.timeKnown)}
                        <details className="mt-1 max-w-52 text-xs text-muted-foreground">
                          <summary>{receipt.backfill ? "後日追加の記録" : "会計ID"}</summary>
                          <span className="break-all whitespace-normal">{receipt.id}</span>
                          {receipt.backfill && <>
                            <p>追加日時 {formatRegisterSaleDateTime(new Date(receipt.backfill.addedAt))}</p>
                            <p className="whitespace-pre-wrap break-words">{receipt.backfill.reason}</p>
                          </>}
                        </details>
                      </div>,
                      receipt.store.label,
                      <ul key="staff" className="min-w-28">{receipt.staff.map((staff) => (
                        <li key={staff.id}>{staff.label} · {yen(staff.total)} · {count(staff.customers, "人")}</li>
                      ))}</ul>,
                      <ul key="items" className="min-w-32">{[...receipt.items, ...receipt.retailItems].map((item) => (
                        <li key={item.id}>{item.label} · {yen(item.price)} × {item.quantity}</li>
                      ))}</ul>,
                      <ul key="customers" className="min-w-28">{receipt.customers.map((person, index) => (
                        <li key={index}>
                          {[person.staffName, receipt.items.find((item) => item.id === person.menuId)?.label, person.gender, person.age,
                            person.extraCount ? `追加 × ${person.extraCount}` : null].filter(Boolean).join(" · ")}
                        </li>
                      ))}</ul>,
                      receipt.payment,
                      <div key="total" className="whitespace-nowrap">
                        {yen(total)}
                        {receipt.retailItems.length > 0 && <p className="text-xs text-muted-foreground">
                          店販込み {yen(receipt.total + receipt.retailTotal)}
                        </p>}
                        {filters.staff && <p className="text-xs text-muted-foreground">会計全体 {yen(receipt.total)}</p>}
                      </div>,
                      `${count(customers, "人")} · ${statusLabels[receipt.status] ?? receipt.status}`,
                      receipt.status === "active" && (
                        <div key="actions" className="flex gap-2 whitespace-nowrap">
                          <Link className={linkClass} href={`/admin/register-sales/${encodeURIComponent(receipt.id)}/edit`}>修正</Link>
                          {access.role === "OWNER" && <Link className={linkClass + " text-destructive"} href={`/admin/register-sales/${encodeURIComponent(receipt.id)}/cancel`}>取消</Link>}
                        </div>
                      ),
                    ])} />
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      {data.page > 1 && <Link className={linkClass} href={pageHref(data.page - 1)}>前のページ</Link>}
                      <span>{data.page} / {data.pageCount} ページ · {count(data.matches, "件")}</span>
                      {data.page < data.pageCount && <Link className={linkClass} href={pageHref(data.page + 1)}>次のページ</Link>}
                    </div>
                  </SectionBlock>
                </>
              ) : <p className="rounded-xl bg-card p-4 text-sm text-muted-foreground">選択した条件の会計はありません。</p>}
            </>
          )}
      </div>
    </AdminShell>
  );
}
