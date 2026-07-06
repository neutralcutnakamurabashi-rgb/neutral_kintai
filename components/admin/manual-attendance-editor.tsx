"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminStore } from "@/lib/admin/types";

export function ManualAttendanceEditor({
  employeeId,
  defaultStoreId,
  initialStoreId,
  stores,
  periodStart,
  periodEnd,
  initialWorkDate,
  initialClockIn = "09:00",
  initialClockOut = "18:00",
  initialBreakMinutes = 60,
  lockWorkDate = false,
  submitLabel = "保存",
  onCancel,
  compact = false,
}: {
  employeeId: string;
  defaultStoreId: string;
  initialStoreId?: string;
  stores: AdminStore[];
  periodStart: string;
  periodEnd: string;
  initialWorkDate: string;
  initialClockIn?: string;
  initialClockOut?: string;
  initialBreakMinutes?: number;
  lockWorkDate?: boolean;
  submitLabel?: string;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const [storeId, setStoreId] = useState(initialStoreId ?? defaultStoreId);
  const [workDate, setWorkDate] = useState(initialWorkDate);
  const [clockIn, setClockIn] = useState(initialClockIn);
  const [clockOut, setClockOut] = useState(initialClockOut);
  const [breakMinutes, setBreakMinutes] = useState(initialBreakMinutes);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/attendance/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          storeId,
          workDate,
          clockIn,
          clockOut,
          breakMinutes,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        workHours?: string;
        actualDecimal?: number;
      };

      if (!res.ok) {
        setFeedback(data.error ?? "保存に失敗しました");
        return;
      }

      const detail =
        data.workHours != null && data.actualDecimal != null
          ? `（労働 ${data.workHours} / 実働 ${data.actualDecimal}h）`
          : "";
      setFeedback(`${data.message ?? "保存しました"}${detail}`);
      router.refresh();
      onCancel?.();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={
        compact
          ? "space-y-3"
          : "space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
      }
    >
      {!compact && (
        <p className="text-xs text-muted-foreground">
          同日の既存打刻・修正申請は上書きされます。
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">日付</span>
          <Input
            type="date"
            value={workDate}
            min={periodStart}
            max={periodEnd}
            onChange={(e) => setWorkDate(e.target.value)}
            required
            disabled={lockWorkDate}
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">店舗</span>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            required
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">出社</span>
          <Input
            type="time"
            value={clockIn}
            onChange={(e) => setClockIn(e.target.value)}
            required
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">退社</span>
          <Input
            type="time"
            value={clockOut}
            onChange={(e) => setClockOut(e.target.value)}
            required
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">休憩（分）</span>
          <Input
            type="number"
            min={0}
            max={120}
            step={1}
            value={breakMinutes}
            onChange={(e) =>
              setBreakMinutes(
                Math.max(0, Math.min(120, Number(e.target.value) || 0)),
              )
            }
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "保存中…" : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            キャンセル
          </Button>
        )}
      </div>

      {feedback && (
        <p
          className={`text-xs ${feedback.includes("失敗") || feedback.includes("エラー") ? "text-destructive" : "text-muted-foreground"}`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
