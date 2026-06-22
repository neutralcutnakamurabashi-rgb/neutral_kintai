import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getAuditLogs } from "@/lib/admin/queries";
import { AdminShell, DataTable, SectionBlock } from "@/components/layout/admin-shell";

export default async function AuditPage() {
  const session = await requireAdminSession();
  const [period, auditLogs] = await Promise.all([
    getClosingPeriod(),
    getAuditLogs(),
  ]);

  return (
    <AdminShell
      title="監査ログ"
      description="打刻・修正申請・承認・月次確定の履歴"
      periodLabel={period.label}
    >
      <SectionBlock title="直近の操作">
        <DataTable
          headers={["日時", "操作者", "操作", "対象", "詳細"]}
          rows={
            auditLogs.length > 0
              ? auditLogs.map((log) => [
                  log.at,
                  log.actor,
                  log.action,
                  log.target,
                  <span key={log.id} className="text-muted-foreground">
                    {log.detail}
                  </span>,
                ])
              : [["（データなし）", "—", "—", "—", "—"]]
          }
        />
      </SectionBlock>
    </AdminShell>
  );
}
