"use client";

import { useState } from "react";

import {
  AdminShell,
  SectionBlock,
} from "@/components/layout/admin-shell";
import { ValueDiff } from "@/components/kiosk/correction-inputs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { correctionSummary } from "@/lib/corrections";
import type { CorrectionListItem } from "@/lib/corrections/types";

export function CorrectionsClient({
  initialPending,
  initialDone,
  periodLabel,
}: {
  initialPending: CorrectionListItem[];
  initialDone: CorrectionListItem[];
  periodLabel?: string;
}) {
  const [pending, setPending] = useState(initialPending);
  const [done, setDone] = useState(initialDone);
  const [lastFeedback, setLastFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  async function review(id: string, action: "approve" | "reject") {
    setProcessingId(id);
    try {
      const res = await fetch(`/api/admin/corrections/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setLastFeedback({
          type: "error",
          message: data.error ?? "処理に失敗しました",
        });
        return;
      }

      const req = pending.find((item) => item.id === id);
      if (!req) return;

      setPending((list) => list.filter((item) => item.id !== id));
      setDone((list) => [
        {
          ...req,
          status: action === "approve" ? "approved" : "rejected",
        },
        ...list,
      ]);

      if (action === "approve") {
        setLastFeedback({
          type: "success",
          message: data.message ?? `${req.employeeName}の申請を承認しました`,
        });
      } else {
        setLastFeedback({
          type: "success",
          message: data.message ?? `${req.employeeName}の申請を却下しました`,
        });
      }
    } catch {
      setLastFeedback({
        type: "error",
        message: "通信エラーが発生しました",
      });
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <AdminShell
      title="修正申請"
      description="数値の変更を確認して承認 — 承認すると日次・月次の該当欄が自動更新されます"
      periodLabel={periodLabel}
      actions={
        <Badge variant="warning">{pending.length}件 承認待ち</Badge>
      }
    >
      <div className="space-y-8">
        {lastFeedback && (
          <div
            className={
              lastFeedback.type === "error"
                ? "rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                : "rounded-xl border border-primary/20 bg-accent px-4 py-3 text-sm text-foreground"
            }
          >
            {lastFeedback.message}
          </div>
        )}

        <SectionBlock title="承認待ち">
          <div className="space-y-3">
            {pending.length === 0 && (
              <p className="text-sm text-muted-foreground">
                承認待ちの申請はありません
              </p>
            )}
            {pending.map((req) => (
              <Card key={req.id} className="py-4">
                <CardHeader className="pb-0">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-sm">
                        {req.employeeName}
                        <span className="ml-2 font-normal text-muted-foreground">
                          {req.date} · {req.storeName}
                        </span>
                      </CardTitle>

                      <div className="mt-3 space-y-2">
                        <ValueDiff
                          fieldLabel={req.fieldLabel}
                          before={req.beforeValue}
                          after={req.afterValue}
                        />
                        <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-4 py-2 text-sm">
                          <span className="text-muted-foreground">理由</span>
                          <Badge variant="outline">{req.reasonLabel}</Badge>
                        </div>
                        {req.workHoursAfter && (
                          <p className="px-1 text-xs text-muted-foreground">
                            承認後の労働時間:{" "}
                            <span className="font-medium tabular-nums text-foreground">
                              {req.workHoursAfter}
                            </span>
                            （実働{" "}
                            <span className="font-medium tabular-nums text-foreground">
                              {req.actualDecimalAfter}
                            </span>
                            ）
                          </p>
                        )}
                      </div>

                      <p className="mt-2 text-xs text-muted-foreground">
                        申請: {req.requestedAt}
                      </p>
                    </div>
                    <Badge variant="warning">承認待ち</Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex gap-2 pt-3">
                  <Button
                    size="sm"
                    disabled={processingId === req.id}
                    onClick={() => void review(req.id, "approve")}
                  >
                    承認して反映
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={processingId === req.id}
                    onClick={() => void review(req.id, "reject")}
                  >
                    却下
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </SectionBlock>

        <SectionBlock title="処理済み">
          <div className="space-y-2">
            {done.length === 0 && (
              <p className="text-sm text-muted-foreground">
                処理済みの申請はありません
              </p>
            )}
            {done.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between rounded-lg bg-card px-4 py-3 ring-1 ring-foreground/10"
              >
                <div>
                  <p className="text-sm font-medium">
                    {req.employeeName} —{" "}
                    {correctionSummary(
                      req.fieldLabel,
                      req.beforeValue,
                      req.afterValue,
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {req.reasonLabel} · {req.requestedAt}
                  </p>
                </div>
                <Badge
                  variant={
                    req.status === "approved" ? "success" : "destructive"
                  }
                >
                  {req.status === "approved" ? "承認済" : "却下"}
                </Badge>
              </div>
            ))}
          </div>
        </SectionBlock>
      </div>
    </AdminShell>
  );
}
