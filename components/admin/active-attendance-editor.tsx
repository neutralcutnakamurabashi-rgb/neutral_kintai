"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminStore } from "@/lib/admin/types";

export function ActiveAttendanceEditor({
  employeeId,
  workDate,
  stores,
  initialStoreId,
  initialClockIn,
  hasStoreMove,
  onCancel,
}: {
  employeeId: string;
  workDate: string;
  stores: AdminStore[];
  initialStoreId: string;
  initialClockIn: string;
  hasStoreMove: boolean;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [storeId, setStoreId] = useState(initialStoreId);
  const [clockIn, setClockIn] = useState(initialClockIn);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/attendance/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          workDate,
          storeId,
          clockIn,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback(data.error ?? "保存に失敗しました");
        return;
      }
      setFeedback(data.message ?? "保存しました");
      router.refresh();
      onCancel?.();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  if (hasStoreMove) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        移動履歴があるため、勤務中は店舗だけ変更できません。退勤後に「詳細修正」を使ってください。
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <p className="text-xs text-muted-foreground">
        勤務中の修正です。退社時刻は変更されず、休憩・移動の打刻も保持されます。
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">店舗</span>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            value={storeId}
            onChange={(event) => setStoreId(event.target.value)}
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
            onChange={(event) => setClockIn(event.target.value)}
            required
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "保存中…" : "保存"}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            キャンセル
          </Button>
        )}
      </div>
      {feedback && (
        <p
          className={`text-xs ${feedback.includes("失敗") || feedback.includes("エラー") || feedback.includes("できません") ? "text-destructive" : "text-muted-foreground"}`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
