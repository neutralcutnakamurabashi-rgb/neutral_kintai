"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function MonthlyGasSyncButton({
  periodLabel,
  isOwner,
}: {
  periodLabel: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOwner) return null;

  async function handleSync() {
    if (
      !window.confirm(
        `${periodLabel} のデータを GAS シート（コピー/本番）へ書き込みます。よろしいですか？`,
      )
    ) {
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/monthly/gas-sync", { method: "POST" });
      const data = (await res.json()) as {
        message?: string;
        gasDetail?: string;
        error?: string;
      };

      if (!res.ok) {
        setFeedback(data.error ?? "GAS連携に失敗しました");
        return;
      }

      const detail = data.gasDetail ? ` ${data.gasDetail}` : "";
      setFeedback(`${data.message ?? "連携しました"}${detail}`);
      router.refresh();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={loading} onClick={handleSync}>
        {loading ? "連携中…" : "GAS再連携（確定済み）"}
      </Button>
      {feedback && (
        <p className="max-w-xs text-right text-xs text-muted-foreground">
          {feedback}
        </p>
      )}
    </div>
  );
}
