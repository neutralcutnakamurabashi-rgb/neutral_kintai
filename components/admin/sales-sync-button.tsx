"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SalesSyncButton({
  isOwner,
  periodLabel,
  tabName,
}: {
  isOwner: boolean;
  periodLabel: string;
  tabName: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    lines: string[];
  } | null>(null);

  if (!isOwner) return null;

  async function handleSync() {
    if (
      !window.confirm(
        `「${periodLabel}」の個人売上シート（${tabName}）を同期します。よろしいですか？`,
      )
    ) {
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/sales/sync", { method: "POST" });
      const data = (await res.json()) as {
        error?: string;
        syncedEmployees?: number;
        upsertedRows?: number;
        messages?: string[];
      };

      if (!res.ok) {
        setFeedback({
          tone: "error",
          lines: [data.error ?? "同期に失敗しました"],
        });
        return;
      }

      setFeedback({
        tone: "success",
        lines: [
          `${data.syncedEmployees ?? 0}名・${data.upsertedRows ?? 0}日分を同期しました`,
          ...(data.messages ?? []).slice(0, 5),
        ],
      });
      router.refresh();
    } catch {
      setFeedback({
        tone: "error",
        lines: ["通信エラーが発生しました"],
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={loading} onClick={handleSync}>
        {loading ? "同期中…" : "売上を同期"}
      </Button>
      {feedback && (
        <div
          className={cn(
            "max-w-sm rounded-lg border px-3 py-2 text-right text-xs",
            feedback.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-900 dark:text-emerald-200"
              : "border-destructive/30 bg-destructive/5 text-destructive",
          )}
        >
          {feedback.lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>
      )}
    </div>
  );
}
