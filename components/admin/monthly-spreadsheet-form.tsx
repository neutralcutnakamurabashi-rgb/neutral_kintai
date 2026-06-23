"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SheetsServiceAccountShareHint } from "@/components/admin/sheets-service-account-share-hint";
import { spreadsheetUrl } from "@/lib/sheets/spreadsheet-id";

export function MonthlySpreadsheetForm({
  monthlyCloseId,
  periodLabel,
  currentSpreadsheetId,
  isOwner,
  serviceAccountEmail,
}: {
  monthlyCloseId: string;
  periodLabel: string;
  currentSpreadsheetId: string | null;
  isOwner: boolean;
  serviceAccountEmail: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(
    currentSpreadsheetId ? spreadsheetUrl(currentSpreadsheetId) : "",
  );
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOwner) return null;

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/monthly/spreadsheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthlyCloseId,
          spreadsheetUrl: value,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };

      if (!res.ok) {
        setFeedback(data.error ?? "保存に失敗しました");
        return;
      }

      setFeedback(data.message ?? "保存しました");
      router.refresh();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      {serviceAccountEmail && (
        <SheetsServiceAccountShareHint
          serviceAccountEmail={serviceAccountEmail}
        />
      )}
      <form
      onSubmit={handleSave}
      className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      <div>
        <p className="text-sm font-medium">給与シート URL（{periodLabel}）</p>
        <p className="mt-1 text-xs text-muted-foreground">
          毎月コピーしたファイルの URL を貼り付けて保存。Vercel の ID
          差し替えは不要です。
        </p>
      </div>
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="https://docs.google.com/spreadsheets/d/..."
        required
      />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "保存中…" : "給与シート URL を保存"}
        </Button>
        {currentSpreadsheetId && (
          <a
            href={spreadsheetUrl(currentSpreadsheetId)}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-primary underline"
          >
            登録済みシートを開く
          </a>
        )}
      </div>
      {feedback && <p className="text-xs text-muted-foreground">{feedback}</p>}
    </form>
    </div>
  );
}
