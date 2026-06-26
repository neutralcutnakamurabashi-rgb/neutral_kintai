"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ActiveClockOutEditor({
  employeeId,
  workDate,
  initialClockIn,
  initialClockOut = "18:00",
  onCancel,
}: {
  employeeId: string;
  workDate: string;
  initialClockIn: string;
  initialClockOut?: string;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [clockOut, setClockOut] = useState(initialClockOut);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/attendance/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          workDate,
          clockOut,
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

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <p className="text-xs text-muted-foreground">
        出社・休憩・移動の打刻はそのまま保持し、退社時刻だけ追加します。
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">出社（参照）</span>
          <Input type="time" value={initialClockIn} disabled />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">退社</span>
          <Input
            type="time"
            value={clockOut}
            onChange={(event) => setClockOut(event.target.value)}
            required
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "保存中…" : "退社を登録"}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            キャンセル
          </Button>
        )}
      </div>
      {feedback && (
        <p
          className={`text-xs ${feedback.includes("失敗") || feedback.includes("エラー") || feedback.includes("できません") || feedback.includes("後に") ? "text-destructive" : "text-muted-foreground"}`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
