import Link from "next/link";

import {
  requireAdminSession,
  getClosingPeriod,
  getClosingPeriodById,
  listClosingPeriodsForNav,
} from "@/lib/admin/context";
import { AdminShell, SectionBlock, StatCard } from "@/components/layout/admin-shell";
import { PayrollSummaryTable } from "@/components/admin/payroll-summary-table";
import { getPayrollRows } from "@/lib/payroll/queries";
import { formatYen } from "@/lib/payroll/format";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ periodId?: string }>;
}) {
  const session = await requireAdminSession();
  const params = await searchParams;
  const periods = await listClosingPeriodsForNav();
  const requested = params.periodId
    ? await getClosingPeriodById(params.periodId)
    : null;
  const period = requested ?? (await getClosingPeriod());

  const rows = await getPayrollRows(session, period);
  const netTotal = rows.reduce((sum, row) => sum + row.netPayYen, 0);
  const index = periods.findIndex((item) => item.id === period.id);
  const prevId = index > 0 ? periods[index - 1].id : null;
  const nextId =
    index >= 0 && index < periods.length - 1 ? periods[index + 1].id : null;

  return (
    <AdminShell
      title="給与計算"
      description={`${period.label}（${period.start} 〜 ${period.end}）`}
      periodLabel={period.label}
      actions={
        <div className="flex items-center gap-2">
          {prevId ? (
            <Link
              href={`/admin/payroll?periodId=${prevId}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              ← 前の期間
            </Link>
          ) : null}
          {nextId ? (
            <Link
              href={`/admin/payroll?periodId=${nextId}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              次の期間 →
            </Link>
          ) : null}
        </div>
      }
    >
      <div className="space-y-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="ステータス"
            value={period.status === "open" ? "未確定" : "確定済"}
            sub={
              period.status === "open"
                ? "時間とマスタから都度計算"
                : "確定時の金額を保持"
            }
          />
          <StatCard label="対象従業員" value={`${rows.length}名`} />
          <StatCard label="差引支給合計" value={formatYen(netTotal)} />
        </div>

        <SectionBlock title={`${period.label} 給与計算サマリー`}>
          <p className="mb-3 text-xs text-muted-foreground">
            基本給・残業・雇用保険・所得税は自動計算です。健康保険・厚生年金・住民税は従業員マスタの月額、
            黄色い欄は毎月の手入力です。
            {session.role === "OWNER" && period.status === "open" && (
              <> 手入力はフォーカスを外すと保存されます。</>
            )}
          </p>
          {period.id ? (
            <PayrollSummaryTable
              rows={rows}
              periodId={period.id}
              periodLabel={period.label}
              periodOpen={period.status === "open"}
              isOwner={session.role === "OWNER"}
            />
          ) : (
            <p className="text-sm text-muted-foreground">締め期間がありません。</p>
          )}
        </SectionBlock>
      </div>
    </AdminShell>
  );
}
