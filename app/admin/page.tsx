import Link from "next/link";

import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getDashboardData } from "@/lib/admin/queries";
import { getUnclosedSessions } from "@/lib/admin/open-sessions";
import { SalesSyncButton } from "@/components/admin/sales-sync-button";
import {
  AdminShell,
  DataTable,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { UnclosedSessionsAlert } from "@/components/admin/unclosed-sessions-alert";
import { statusLabel, statusVariant } from "@/lib/attendance/status";
import { formatSalesYen } from "@/lib/sales/format";
import { buildSalesSheetTabName } from "@/lib/sales/tab-name";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function AdminDashboardPage() {
  const session = await requireAdminSession();
  const [period, dashboard, unclosedSessions] = await Promise.all([
    getClosingPeriod(),
    getDashboardData(session),
    getUnclosedSessions(session),
  ]);
  const salesTabName = buildSalesSheetTabName(period.startDate);
  const showSales = session.role === "OWNER";

  return (
    <AdminShell
      title="ダッシュボード"
      description={`本日の出勤状況 — ${dashboard.todayLabel}`}
      periodLabel={period.label}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {showSales && (
            <SalesSyncButton
              isOwner
              periodLabel={period.label}
              tabName={salesTabName}
            />
          )}
          <Link href="/admin/corrections">
            <Button variant="outline" size="sm">
              申請 {dashboard.stats.pendingCorrectionCount}件
            </Button>
          </Link>
        </div>
      }
    >
      <div className="space-y-8">
        <UnclosedSessionsAlert sessions={unclosedSessions} />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="出勤中"
            value={`${dashboard.stats.workingCount}名`}
            sub="移動中含む"
          />
          <StatCard label="休憩中" value={`${dashboard.stats.breakCount}名`} />
          <StatCard label="未出勤" value={`${dashboard.stats.offCount}名`} />
          <StatCard
            label="承認待ち"
            value={`${dashboard.stats.pendingCorrectionCount}件`}
            sub="修正申請"
          />
        </div>

        <SectionBlock title="本日の出勤状況">
          {showSales && (
            <p className="mb-3 text-xs text-muted-foreground">
              売上は個人シート（{salesTabName}）から同期します。未登録の従業員は従業員管理で URL を設定してください。
            </p>
          )}
          <DataTable
            headers={
              showSales
                ? [
                    "従業員",
                    "店舗",
                    "状態",
                    "開始",
                    "直近の売上",
                    "今月累計",
                    "セグメント",
                  ]
                : ["従業員", "店舗", "状態", "開始", "セグメント"]
            }
            rows={
              dashboard.rows.length > 0
                ? dashboard.rows.map((row) => {
                    const base = [
                      showSales ? (
                        <Link
                          key={`${row.employeeId}-name`}
                          href={`/admin/employees/${row.employeeId}`}
                          className="font-medium hover:underline"
                        >
                          {row.employeeName}
                        </Link>
                      ) : (
                        row.employeeName
                      ),
                      row.storeName,
                      <Badge
                        key={`${row.employeeId}-status`}
                        variant={statusVariant(row.status)}
                      >
                        {statusLabel(row.status)}
                      </Badge>,
                      row.since,
                    ];

                    if (showSales) {
                      base.push(
                        row.latestSales != null ? (
                          <span key={`${row.employeeId}-latest-sales`}>
                            {formatSalesYen(row.latestSales)}（
                            {row.latestCustomers ?? 0}客）
                            {row.latestSalesDateLabel && (
                              <span className="ml-1 text-xs text-muted-foreground">
                                {row.latestSalesDateLabel}時点
                              </span>
                            )}
                          </span>
                        ) : (
                          "—"
                        ),
                        row.periodSales > 0
                          ? `${formatSalesYen(row.periodSales)}（${row.periodCustomers}客）`
                          : "—",
                      );
                    }

                    base.push(
                      <span
                        key={`${row.employeeId}-seg`}
                        className="text-muted-foreground"
                      >
                        {row.segment}
                      </span>,
                    );

                    return base;
                  })
                : [
                    showSales
                      ? ["（データなし）", "—", "—", "—", "—", "—", "—"]
                      : ["（データなし）", "—", "—", "—", "—"],
                  ]
            }
          />
        </SectionBlock>

        <SectionBlock title="クイックアクション">
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/daily">
              <Button variant="outline" size="sm">
                日次勤怠を見る
              </Button>
            </Link>
            <Link href="/admin/monthly">
              <Button variant="outline" size="sm">
                月次勤怠
              </Button>
            </Link>
            <Link href="/admin/employees">
              <Button variant="outline" size="sm">
                従業員管理
              </Button>
            </Link>
            <Link
              href={
                session.storeId
                  ? `/kiosk?storeId=${encodeURIComponent(session.storeId)}`
                  : "/kiosk"
              }
            >
              <Button size="sm">キオスクを開く</Button>
            </Link>
          </div>
        </SectionBlock>
      </div>
    </AdminShell>
  );
}
