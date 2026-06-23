import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import {
  getAdminEmployees,
  getAdminStores,
  getDailyRecords,
  toGasPreviewRow,
} from "@/lib/admin/queries";
import {
  AdminShell,
  DataTable,
  SectionBlock,
} from "@/components/layout/admin-shell";
import { ManualAttendanceForm } from "@/components/admin/manual-attendance-form";
import { statusLabel, statusVariant } from "@/lib/attendance/status";
import { Badge } from "@/components/ui/badge";
import { formatJstDateKey } from "@/lib/time/dates";

export default async function DailyPage() {
  const session = await requireAdminSession();
  const period = await getClosingPeriod();
  const [employees, stores, { records }] = await Promise.all([
    getAdminEmployees(session),
    getAdminStores(session),
    getDailyRecords(session),
  ]);

  const gasPreview = records.find(
    (record) => record.clockOut && record.actualDecimal != null,
  );

  return (
    <AdminShell
      title="日次勤怠"
      description="店舗別・日別の出退勤とセグメント明細"
      periodLabel={period.label}
    >
      <div className="space-y-6">
        {session.role === "OWNER" && period.status === "open" && (
          <SectionBlock title="勤怠登録">
            <ManualAttendanceForm
              employees={employees.filter((e) => e.role !== "owner")}
              stores={stores}
              periodLabel={period.label}
              periodStart={formatJstDateKey(period.startDate)}
              periodEnd={formatJstDateKey(period.endDate)}
            />
          </SectionBlock>
        )}

        <div className="flex flex-wrap gap-2">
          {stores.map((store) => (
            <Badge key={store.id} variant="outline">
              {store.name}
            </Badge>
          ))}
        </div>

        <SectionBlock title="日次一覧">
          <DataTable
            headers={[
              "日付",
              "従業員",
              "店舗",
              "出社",
              "休憩",
              "退社",
              "労働",
              "実働",
              "状態",
              "セグメント",
            ]}
            rows={
              records.length > 0
                ? records.map((record) => [
                    record.dateLabel,
                    record.employeeName,
                    record.storeName,
                    record.clockIn ?? "—",
                    record.breakTime ?? "—",
                    record.clockOut ?? "—",
                    record.workHours ?? "—",
                    record.actualDecimal?.toString() ?? "—",
                    <Badge key={record.id} variant={statusVariant(record.status)}>
                      {statusLabel(record.status)}
                    </Badge>,
                    <span
                      key={`${record.id}-seg`}
                      className="text-xs text-muted-foreground"
                    >
                      {record.segments}
                      {record.hasCorrection && (
                        <Badge variant="warning" className="ml-2">
                          申請中
                        </Badge>
                      )}
                    </span>,
                  ])
                : [["（データなし）", "—", "—", "—", "—", "—", "—", "—", "—", "—"]]
            }
          />
        </SectionBlock>

        {gasPreview && (
          <SectionBlock
            title={`GAS出力プレビュー（${gasPreview.employeeName} / ${gasPreview.dateLabel}）`}
          >
            {(() => {
              const row = toGasPreviewRow(gasPreview);
              return (
                <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <th className="px-4 py-2 text-left">日付</th>
                        <th className="bg-blue-50 px-4 py-2 text-left">出社</th>
                        <th className="bg-pink-50 px-4 py-2 text-left">休憩</th>
                        <th className="bg-sky-50 px-4 py-2 text-left">退社</th>
                        <th className="px-4 py-2 text-left">労働</th>
                        <th className="bg-green-50 px-4 py-2 text-left">時間内</th>
                        <th className="bg-amber-50 px-4 py-2 text-left">時間外</th>
                        <th className="px-4 py-2 text-left">実働</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="px-4 py-2">{row.dateLabel}</td>
                        <td className="bg-blue-50/50 px-4 py-2 tabular-nums">
                          {row.clockIn}
                        </td>
                        <td className="bg-pink-50/50 px-4 py-2 tabular-nums">
                          {row.breakTime}
                        </td>
                        <td className="bg-sky-50/50 px-4 py-2 tabular-nums">
                          {row.clockOut}
                        </td>
                        <td className="px-4 py-2 tabular-nums">{row.workHours}</td>
                        <td className="bg-green-50/50 px-4 py-2 tabular-nums">
                          {row.regularHours}
                        </td>
                        <td className="bg-amber-50/50 px-4 py-2 tabular-nums">
                          {row.overtimeHours ?? "—"}
                        </td>
                        <td className="px-4 py-2 font-medium tabular-nums">
                          {row.actualDecimal}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="border-t px-4 py-2 text-xs text-muted-foreground">
                    確定後に Sheets API で既存GAS給与シートへ書き込み
                  </p>
                </div>
              );
            })()}
          </SectionBlock>
        )}
      </div>
    </AdminShell>
  );
}
