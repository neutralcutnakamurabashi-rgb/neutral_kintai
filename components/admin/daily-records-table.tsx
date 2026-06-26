"use client";

import { useMemo, useState } from "react";

import { DataTable } from "@/components/layout/admin-shell";
import { statusLabel, statusVariant } from "@/lib/attendance/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminStore, DailyRecord } from "@/lib/admin/types";

export function DailyRecordsTable({
  records,
  stores,
  defaultDate,
  defaultStoreId,
}: {
  records: DailyRecord[];
  stores: AdminStore[];
  defaultDate: string;
  defaultStoreId: string | null;
}) {
  const [dateFilter, setDateFilter] = useState(defaultDate);
  const [storeFilter, setStoreFilter] = useState(defaultStoreId ?? "all");

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      if (dateFilter && record.date !== dateFilter) return false;
      if (storeFilter !== "all" && record.storeId !== storeFilter) return false;
      return true;
    });
  }, [records, dateFilter, storeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">日付</span>
          <input
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">店舗（実勤務）</span>
          <select
            value={storeFilter}
            onChange={(event) => setStoreFilter(event.target.value)}
            className="flex h-9 min-w-[10rem] rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="all">すべて</option>
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setDateFilter(defaultDate);
            setStoreFilter(defaultStoreId ?? "all");
          }}
        >
          今日に戻す
        </Button>
        <p className="text-xs text-muted-foreground">
          {filteredRecords.length}件表示
        </p>
      </div>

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
          filteredRecords.length > 0
            ? filteredRecords.map((record) => [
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
            : [["（該当なし）", "—", "—", "—", "—", "—", "—", "—", "—", "—"]]
        }
      />
    </div>
  );
}
