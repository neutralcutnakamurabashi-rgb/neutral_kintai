import Link from "next/link";

import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getDashboardData } from "@/lib/admin/queries";
import { getUnclosedSessions } from "@/lib/admin/open-sessions";
import {
  AdminShell,
  DataTable,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { UnclosedSessionsAlert } from "@/components/admin/unclosed-sessions-alert";
import { statusLabel, statusVariant } from "@/lib/attendance/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function AdminDashboardPage() {
  const session = await requireAdminSession();
  const [period, dashboard, unclosedSessions] = await Promise.all([
    getClosingPeriod(),
    getDashboardData(session),
    getUnclosedSessions(session),
  ]);

  return (
    <AdminShell
      title="ダッシュボード"
      description={`本日の出勤状況 — ${dashboard.todayLabel}`}
      periodLabel={period.label}
      actions={
        <Link href="/admin/corrections">
          <Button variant="outline" size="sm">
            申請 {dashboard.stats.pendingCorrectionCount}件
          </Button>
        </Link>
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
          <DataTable
            headers={["従業員", "店舗", "状態", "開始", "セグメント"]}
            rows={
              dashboard.rows.length > 0
                ? dashboard.rows.map((row) => [
                    row.employeeName,
                    row.storeName,
                    <Badge
                      key={row.employeeName}
                      variant={statusVariant(row.status)}
                    >
                      {statusLabel(row.status)}
                    </Badge>,
                    row.since,
                    <span
                      key={`${row.employeeName}-seg`}
                      className="text-muted-foreground"
                    >
                      {row.segment}
                    </span>,
                  ])
                : [["（データなし）", "—", "—", "—", "—"]]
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
                月次集計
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
