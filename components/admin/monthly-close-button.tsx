"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function MonthlyCloseButton({
  disabled,
  isOwner,
}: {
  disabled: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleClose() {
    if (
      !window.confirm(
        "この締め期間を確定します。確定後は打刻データの集計が固定され、GASシートへ書き込みます。よろしいですか？",
      )
    ) {
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/monthly/close", { method: "POST" });
      const data = (await res.json()) as {
        message?: string;
        gasDetail?: string;
        error?: string;
      };

      if (!res.ok) {
        setFeedback(data.error ?? "確定に失敗しました");
        return;
      }

      const detail = data.gasDetail ? ` ${data.gasDetail}` : "";
      setFeedback(`${data.message ?? "確定しました"}${detail}`);
      router.refresh();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  if (!isOwner) {
    return (
      <Button size="sm" disabled>
        確定（オーナーのみ）
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        disabled={disabled || loading}
        onClick={handleClose}
      >
        {loading ? "確定中…" : "確定してGAS連携"}
      </Button>
      {feedback && (
        <p className="max-w-xs text-right text-xs text-muted-foreground">
          {feedback}
        </p>
      )}
    </div>
  );
}
