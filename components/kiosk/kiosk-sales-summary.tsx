import type { KioskSalesSummary, KioskSalesSummaryRow } from "@/lib/sales/kiosk-summary";
import { formatSalesYen } from "@/lib/sales/format";
import { cn } from "@/lib/utils";

export function KioskSalesSummaryView({
  employeeName,
  summary,
  todayKey,
  loading,
  error,
  onEditDay,
  onViewRegisterDay,
}: {
  employeeName: string;
  summary: KioskSalesSummary | null;
  todayKey: string;
  loading: boolean;
  error: string | null;
  onEditDay?: (row: KioskSalesSummaryRow) => void;
  onViewRegisterDay?: (row: KioskSalesSummaryRow) => void;
}) {
  if (loading) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        読み込み中…
      </p>
    );
  }

  if (error) {
    return (
      <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {error}
      </p>
    );
  }

  if (!summary) {
    return null;
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">{employeeName}</p>
        <h2 className="mt-1 text-2xl font-semibold">売上の確認</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          締め期間 {summary.periodLabel}（{summary.periodStart} 〜{" "}
          {summary.periodEnd}）
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-xs text-muted-foreground">期間累計</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatSalesYen(summary.periodAmount)}
          </p>
        </div>
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-xs text-muted-foreground">客数合計</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {summary.periodCustomers.toLocaleString("ja-JP")}客
          </p>
        </div>
      </div>

      {summary.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          この期間の売上はまだ登録されていません。
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">日付</th>
                <th className="px-4 py-2.5 font-medium text-right">売上</th>
                <th className="px-4 py-2.5 font-medium text-right">客数</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr
                  key={row.workDate}
                  className={cn(
                    "border-b border-border/60 last:border-0",
                    row.workDate === todayKey && "bg-emerald-50/80",
                  )}
                >
                  <td className="px-4 py-3">
                    {row.dateLabel}
                    <div className="flex flex-wrap gap-2 text-xs">
                      {row.register && onViewRegisterDay && <button type="button" className="min-h-8 underline"
                        onClick={() => onViewRegisterDay(row)}>会計を確認</button>}
                      {row.manual && onEditDay && <button type="button" className="min-h-8 underline"
                        onClick={() => onEditDay(row)}>{row.register ? "手入力分を修正" : "修正"}</button>}
                    </div>
                    {row.workDate === todayKey && (
                      <span className="ml-1.5 text-[10px] text-emerald-800">
                        今日
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatSalesYen(row.amount)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {row.customerCount}客
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        {onViewRegisterDay ? "連携済み店舗は会計から集計します。手入力分も日別の合計に含まれます。"
          : "キオスクと管理画面の登録分を表示しています。"}
      </p>
    </div>
  );
}
