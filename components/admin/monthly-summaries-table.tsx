"use client";

import { useState } from "react";

import { SectionBlock } from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { statusLabel, statusVariant } from "@/lib/attendance/status";
import type { DailyRecord, MonthlyEmployeeSummary } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

export function MonthlySummariesTable({
  summaries,
  dailyByEmployee,
  periodLabel,
}: {
  summaries: MonthlyEmployeeSummary[];
  dailyByEmployee: Record<string, DailyRecord[]>;
  periodLabel: string;
}) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    summaries[0]?.employeeId ?? null,
  );

  const selectedSummary = summaries.find(
    (summary) => summary.employeeId === selectedEmployeeId,
  );
  const selectedRows = selectedEmployeeId
    ? (dailyByEmployee[selectedEmployeeId] ?? [])
    : [];

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                {[
                  "従業員",
                  "雇用",
                  "勤務日数",
                  "総労働",
                  "時間内",
                  "時間外",
                  "有給",
                  "時給",
                  "GAS",
                ].map((header) => (
                  <th
                    key={header}
                    className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summaries.length > 0 ? (
                summaries.map((summary) => {
                  const selected = selectedEmployeeId === summary.employeeId;
                  return (
                    <tr
                      key={summary.employeeId}
                      className={cn(
                        "border-b border-border/60 last:border-0",
                        selected ? "bg-primary/5" : "hover:bg-muted/20",
                      )}
                    >
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedEmployeeId(summary.employeeId)
                          }
                          className={cn(
                            "rounded-md px-1 py-0.5 text-left font-medium transition-colors hover:text-primary",
                            selected && "text-primary underline-offset-4 hover:underline",
                          )}
                        >
                          {summary.employeeName}
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        {summary.employmentType === "hourly" ? "時給" : "月給"}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {summary.workingDays}日
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {summary.totalHours}h
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {summary.regularHours}h
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {summary.overtimeHours}h
                      </td>
                      <td className="px-4 py-2.5">
                        {summary.paidLeaveDays > 0
                          ? `${summary.paidLeaveDays}日`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        {summary.hourlyRate
                          ? `¥${summary.hourlyRate.toLocaleString()}`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={summary.gasSynced ? "success" : "outline"}
                        >
                          {summary.gasSynced ? "連携済" : "未連携"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-6 text-center text-muted-foreground"
                  >
                    （データなし）
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSummary && (
        <SectionBlock
          title={`${selectedSummary.employeeName} — ${periodLabel}の勤務一覧`}
        >
          {selectedRows.length > 0 ? (
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      {[
                        "日付",
                        "出社",
                        "休憩",
                        "退社",
                        "労働",
                        "時間内",
                        "時間外",
                        "実働",
                        "状態",
                      ].map((header) => (
                        <th
                          key={header}
                          className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedRows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-border/60 last:border-0"
                      >
                        <td className="px-4 py-2.5">{row.dateLabel}</td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.clockIn ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.breakTime ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.clockOut ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.workHours ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.regularHours ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.overtimeHours ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.actualDecimal ?? "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant={statusVariant(row.status)}>
                            {statusLabel(row.status)}
                          </Badge>
                          {row.hasCorrection && (
                            <Badge variant="warning" className="ml-2">
                              申請中
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">
              この期間の勤務データはありません
            </p>
          )}
        </SectionBlock>
      )}
    </div>
  );
}
