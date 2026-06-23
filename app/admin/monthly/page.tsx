import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import {
  getEmployeeDailyPreview,
  getMonthlySummaries,
} from "@/lib/admin/queries";
import {
  AdminShell,
  DataTable,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { MonthlyCloseButton } from "@/components/admin/monthly-close-button";
import { MonthlyGasSyncButton } from "@/components/admin/monthly-gas-sync-button";
import { MonthlySpreadsheetForm } from "@/components/admin/monthly-spreadsheet-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";

export default async function MonthlyPage() {
  const session = await requireAdminSession();
  const period = await getClosingPeriod();
  const summaries = await getMonthlySummaries(session);
  const preview = summaries[0]
    ? await getEmployeeDailyPreview(session, summaries[0].employeeId)
    : null;
  const lastClosedPeriod = await prisma.monthlyClose.findFirst({
    where: { status: "CLOSED" },
    orderBy: { endDate: "desc" },
    select: { id: true, periodLabel: true, gasSpreadsheetId: true },
  });

  return (
    <AdminShell
      title="月次集計・確定"
      description={`締め期間: ${period.start} 〜 ${period.end}`}
      periodLabel={period.label}
      actions={
        <div className="flex flex-col items-end gap-2">
          <MonthlyCloseButton
            disabled={period.status === "closed" || !period.id}
            isOwner={session.role === "OWNER"}
          />
          {lastClosedPeriod && (
            <MonthlyGasSyncButton
              periodLabel={lastClosedPeriod.periodLabel}
              isOwner={session.role === "OWNER"}
            />
          )}
        </div>
      }
    >
      <div className="space-y-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="締め期間" value={period.label} />
          <StatCard label="対象従業員" value={`${summaries.length}名`} />
          <StatCard
            label="ステータス"
            value={period.status === "open" ? "未確定" : "確定済"}
            sub="確定後のみSheets API書き込み"
          />
        </div>

        <Card className="border-primary/20 bg-primary/5 py-4">
          <CardHeader>
            <CardTitle className="text-sm">確定フロー</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>1. 給与ファイルをコピー → 下の URL 欄に貼り付けて保存</p>
            <p>2. 店長が申請漏れ・打刻ミスを確定前に対応</p>
            <p>3. オーナーが内容を確認 → 確定ボタン</p>
            <p>4. Google スプレッドシート（GAS給与）へ自動書き込み</p>
          </CardContent>
        </Card>

        {period.id && period.status === "open" && (
          <SectionBlock title="今月の給与シート">
            <MonthlySpreadsheetForm
              monthlyCloseId={period.id}
              periodLabel={period.label}
              currentSpreadsheetId={period.gasSpreadsheetId}
              isOwner={session.role === "OWNER"}
            />
          </SectionBlock>
        )}

        {lastClosedPeriod &&
          lastClosedPeriod.id !== period.id &&
          !lastClosedPeriod.gasSpreadsheetId && (
            <SectionBlock title={`${lastClosedPeriod.periodLabel} の給与シート（再連携用）`}>
              <MonthlySpreadsheetForm
                monthlyCloseId={lastClosedPeriod.id}
                periodLabel={lastClosedPeriod.periodLabel}
                currentSpreadsheetId={lastClosedPeriod.gasSpreadsheetId}
                isOwner={session.role === "OWNER"}
              />
            </SectionBlock>
          )}

        <SectionBlock title="従業員別月次集計">
          <DataTable
            headers={[
              "従業員",
              "雇用",
              "勤務日数",
              "総労働",
              "時間内",
              "時間外",
              "有給",
              "時給",
              "GAS",
            ]}
            rows={
              summaries.length > 0
                ? summaries.map((summary) => [
                    summary.employeeName,
                    summary.employmentType === "hourly" ? "時給" : "月給",
                    `${summary.workingDays}日`,
                    `${summary.totalHours}h`,
                    `${summary.regularHours}h`,
                    `${summary.overtimeHours}h`,
                    summary.paidLeaveDays > 0
                      ? `${summary.paidLeaveDays}日`
                      : "—",
                    summary.hourlyRate
                      ? `¥${summary.hourlyRate.toLocaleString()}`
                      : "—",
                    <Badge
                      key={summary.employeeId}
                      variant={summary.gasSynced ? "success" : "outline"}
                    >
                      {summary.gasSynced ? "連携済" : "未連携"}
                    </Badge>,
                  ])
                : [["（データなし）", "—", "—", "—", "—", "—", "—", "—", "—"]]
            }
          />
        </SectionBlock>

        {preview && (
          <SectionBlock title={`${preview.employeeName} — GASシート出力イメージ`}>
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <div className="border-b bg-muted/30 px-4 py-3 text-sm">
                <span className="font-semibold">{preview.employeeName}</span>
                <span className="ml-4 text-muted-foreground">直近の勤務日</span>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="px-3 py-2 text-left">日付</th>
                    <th className="px-3 py-2 text-left">出社</th>
                    <th className="px-3 py-2 text-left">休憩</th>
                    <th className="px-3 py-2 text-left">退社</th>
                    <th className="px-3 py-2 text-left">労働</th>
                    <th className="px-3 py-2 text-left">実働</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {preview.rows.map((row) => (
                    <tr key={row.id} className="border-b border-border/50">
                      <td className="px-3 py-1.5">{row.dateLabel}</td>
                      <td className="px-3 py-1.5">{row.clockIn ?? "—"}</td>
                      <td className="px-3 py-1.5">{row.breakTime ?? "—"}</td>
                      <td className="px-3 py-1.5">{row.clockOut ?? "—"}</td>
                      <td className="px-3 py-1.5">{row.workHours ?? "—"}</td>
                      <td className="px-3 py-1.5">{row.actualDecimal ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionBlock>
        )}
      </div>
    </AdminShell>
  );
}
