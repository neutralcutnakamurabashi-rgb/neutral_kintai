"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { ActiveAttendanceEditor } from "@/components/admin/active-attendance-editor";
import { ActiveClockOutEditor } from "@/components/admin/active-clock-out-editor";
import { ManualAttendanceEditor } from "@/components/admin/manual-attendance-editor";
import { SegmentAttendanceEditor } from "@/components/admin/segment-attendance-editor";
import { SectionBlock } from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { statusLabel, statusVariant } from "@/lib/attendance/status";
import type { AdminStore, DailyRecord, MonthlyEmployeeSummary } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

type EditMode =
  | { kind: "edit"; row: DailyRecord }
  | { kind: "active-edit"; row: DailyRecord }
  | { kind: "active-close"; row: DailyRecord }
  | { kind: "segment-edit"; row: DailyRecord }
  | { kind: "add" }
  | null;

export function MonthlySummariesTable({
  summaries,
  dailyByEmployee,
  periodLabel,
  periodStart,
  periodEnd,
  stores,
  isOwner,
  periodOpen,
}: {
  summaries: MonthlyEmployeeSummary[];
  dailyByEmployee: Record<string, DailyRecord[]>;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  stores: AdminStore[];
  isOwner: boolean;
  periodOpen: boolean;
}) {
  const router = useRouter();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    summaries[0]?.employeeId ?? null,
  );
  const [editMode, setEditMode] = useState<EditMode>(null);
  const [deletingRowId, setDeletingRowId] = useState<string | null>(null);

  const canEdit = isOwner && periodOpen;

  async function handleDelete(row: DailyRecord, employeeId: string) {
    if (
      !window.confirm(
        `${row.dateLabel} の勤怠記録を削除します。よろしいですか？（元に戻せません）`,
      )
    ) {
      return;
    }

    setDeletingRowId(row.id);
    try {
      const res = await fetch("/api/admin/attendance/manual", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId, workDate: row.date }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        window.alert(data.error ?? "削除に失敗しました");
        return;
      }
      setEditMode(null);
      router.refresh();
    } catch {
      window.alert("通信エラーが発生しました");
    } finally {
      setDeletingRowId(null);
    }
  }
  const selectedSummary = summaries.find(
    (summary) => summary.employeeId === selectedEmployeeId,
  );
  const selectedRows = selectedEmployeeId
    ? (dailyByEmployee[selectedEmployeeId] ?? [])
    : [];

  function selectEmployee(employeeId: string) {
    setSelectedEmployeeId(employeeId);
    setEditMode(null);
  }

  const detailHeaders = [
    "日付",
    "店舗",
    "出社",
    "休憩",
    "退社",
    "労働",
    "時間内",
    "時間外",
    "実働",
    "状態",
    ...(canEdit ? ["操作"] : []),
  ];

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
                          onClick={() => selectEmployee(summary.employeeId)}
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
                          ? summary.paidLeaveDaysLabel
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        {summary.hourlyRate
                          ? `¥${summary.hourlyRate.toLocaleString()}`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        {summary.gasSynced === null ? (
                          <Badge variant="outline">未確定</Badge>
                        ) : summary.gasSynced ? (
                          <Badge variant="success">連携済</Badge>
                        ) : (
                          <Badge variant="warning">未連携</Badge>
                        )}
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
          {canEdit && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setEditMode({ kind: "add" })}
              >
                勤務日を追加
              </Button>
              <p className="text-xs text-muted-foreground">
                オーナーのみ。同日の既存打刻は上書きされます。
              </p>
            </div>
          )}

          {canEdit && editMode && (
            <div className="mb-4 rounded-xl bg-muted/30 p-4 ring-1 ring-foreground/10">
              <p className="mb-3 text-sm font-medium">
                {editMode.kind === "add"
                  ? "勤務日を追加"
                  : editMode.kind === "active-edit"
                    ? "店舗・出社を修正（勤務中）"
                    : editMode.kind === "active-close"
                      ? "退社を入力（勤務中）"
                      : editMode.kind === "segment-edit"
                      ? "詳細修正（移動込み）"
                      : "勤怠を修正"}
              </p>
              {editMode.kind === "active-edit" ? (
                <ActiveAttendanceEditor
                  key={`active-${editMode.row.id}`}
                  employeeId={selectedSummary.employeeId}
                  workDate={editMode.row.date}
                  stores={stores}
                  initialStoreId={
                    editMode.row.activeStoreId ??
                    editMode.row.storeId
                  }
                  initialClockIn={editMode.row.clockIn ?? "09:00"}
                  hasStoreMove={editMode.row.hasStoreMove}
                  onCancel={() => setEditMode(null)}
                />
              ) : editMode.kind === "active-close" ? (
                <ActiveClockOutEditor
                  key={`close-${editMode.row.id}`}
                  employeeId={selectedSummary.employeeId}
                  workDate={editMode.row.date}
                  initialClockIn={editMode.row.clockIn ?? "09:00"}
                  onCancel={() => setEditMode(null)}
                />
              ) : editMode.kind === "segment-edit" ? (
                <SegmentAttendanceEditor
                  key={`segment-${editMode.row.id}`}
                  employeeId={selectedSummary.employeeId}
                  workDate={editMode.row.date}
                  stores={stores}
                  defaultStoreId={
                    editMode.row.activeStoreId ??
                    selectedSummary.homeStoreId
                  }
                  onCancel={() => setEditMode(null)}
                />
              ) : (
                <ManualAttendanceEditor
                  key={
                    editMode.kind === "add"
                      ? `add-${selectedSummary.employeeId}`
                      : `edit-${editMode.row.id}`
                  }
                  employeeId={selectedSummary.employeeId}
                  defaultStoreId={selectedSummary.homeStoreId}
                  initialStoreId={
                    editMode.kind === "edit"
                      ? (editMode.row.activeStoreId ?? editMode.row.storeId)
                      : undefined
                  }
                  stores={stores}
                  periodStart={periodStart}
                  periodEnd={periodEnd}
                  initialWorkDate={
                    editMode.kind === "edit" ? editMode.row.date : periodStart
                  }
                  initialClockIn={
                    editMode.kind === "edit"
                      ? (editMode.row.clockIn ?? "09:00")
                      : "09:00"
                  }
                  initialClockOut={
                    editMode.kind === "edit"
                      ? (editMode.row.clockOut ?? "18:00")
                      : "18:00"
                  }
                  lockWorkDate={editMode.kind === "edit"}
                  submitLabel={editMode.kind === "add" ? "追加" : "保存"}
                  compact
                  onCancel={() => setEditMode(null)}
                />
              )}
            </div>
          )}

          {selectedRows.length > 0 ? (
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      {detailHeaders.map((header) => (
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
                        <td className="px-4 py-2.5">
                          {row.storeSegments.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1">
                              {row.storeSegments.map((segment, index) => (
                                <div
                                  key={`${row.id}-store-${index}`}
                                  className="flex items-center gap-1"
                                >
                                  {index > 0 && (
                                    <ArrowRight className="size-3 text-muted-foreground" />
                                  )}
                                  <Badge variant="outline">
                                    {segment.storeName}
                                    {row.hasStoreMove && (
                                      <span className="ml-1 text-muted-foreground">
                                        {segment.start}
                                        {segment.end ? `–${segment.end}` : "–"}
                                      </span>
                                    )}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">
                              {row.storeName}
                            </span>
                          )}
                        </td>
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
                        {canEdit && (
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {row.isActive ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      setEditMode({ kind: "active-edit", row })
                                    }
                                  >
                                    店舗・出社
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      setEditMode({ kind: "active-close", row })
                                    }
                                  >
                                    退社を入力
                                  </Button>
                                </>
                              ) : (
                                <>
                                  {!row.hasStoreMove && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() =>
                                        setEditMode({ kind: "edit", row })
                                      }
                                    >
                                      修正
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      setEditMode({ kind: "segment-edit", row })
                                    }
                                  >
                                    詳細修正
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="text-destructive hover:text-destructive"
                                    disabled={deletingRowId === row.id}
                                    onClick={() =>
                                      handleDelete(row, selectedSummary.employeeId)
                                    }
                                  >
                                    {deletingRowId === row.id ? "削除中…" : "削除"}
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            !editMode && (
              <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">
                この期間の勤務データはありません
                {canEdit && "。「勤務日を追加」から登録できます。"}
              </p>
            )
          )}
        </SectionBlock>
      )}
    </div>
  );
}
