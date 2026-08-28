"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function MonthlyGasSyncButton({
  periodLabel,
  periodStart,
  periodEnd,
  monthlyCloseId,
  canResync,
}: {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  monthlyCloseId: string;
  canResync: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  if (!canResync) return null;

  async function handleSync() {
    if (
      !window.confirm(
        [
          `「${periodLabel}（${periodStart} 〜 ${periodEnd}）」の確定データを`,
          "GAS 給与シートへ書き込みます。",
          "",
          "対象はこの締め期間のみです。よろしいですか？",
        ].join("\n"),
      )
    ) {
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/monthly/gas-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyCloseId }),
      });
      const data = (await res.json()) as {
        message?: string;
        gasDetail?: string;
        error?: string;
      };

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "GAS連携に失敗しました",
        });
        return;
      }

      const detail = data.gasDetail ? ` ${data.gasDetail}` : "";
      setFeedback({
        type: "success",
        message: `${data.message ?? "連携しました"}${detail}`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "通信エラーが発生しました",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={loading} onClick={handleSync}>
        {loading ? "連携中…" : `GAS再連携（${periodLabel}）`}
      </Button>
      <p className="max-w-xs text-right text-[11px] text-muted-foreground">
        対象: {periodStart} 〜 {periodEnd}
      </p>
      {feedback && (
        <p
          className={cn(
            "max-w-xs text-right text-xs",
            feedback.type === "error"
              ? "text-destructive"
              : "text-muted-foreground",
          )}
        >
          {feedback.message}
        </p>
      )}
    </div>
  );
}
