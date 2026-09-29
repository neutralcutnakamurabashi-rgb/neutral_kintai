"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { KioskPaidLeaveSummary } from "@/lib/kiosk/paid-leave-service";
import { formatLeaveDaysShort, PAID_LEAVE_UNIT_DAYS } from "@/lib/paid-leave/format";
import { formatJstDateKey } from "@/lib/time/dates";
import { cn } from "@/lib/utils";

type PaidLeaveScreenProps = {
  employeeName: string;
  employeeId: string;
  pin: string;
  onBack: () => void;
  onSuccess: (message: string) => void;
};

export function PaidLeaveScreen({
  employeeName,
  employeeId,
  pin,
  onBack,
  onSuccess,
}: PaidLeaveScreenProps) {
  const [summary, setSummary] = useState<KioskPaidLeaveSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [leaveDateKey, setLeaveDateKey] = useState(() =>
    formatJstDateKey(new Date()),
  );
  const [days, setDays] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch("/api/kiosk/paid-leave/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId, pin }),
    })
      .then(async (res) => {
        const data = (await res.json()) as KioskPaidLeaveSummary & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "有給情報の取得に失敗しました");
        }
        if (!cancelled) {
          setSummary(data);
          setLeaveDateKey(formatJstDateKey(new Date()));
        }
      })
      .catch((fetchError) => {
        if (!cancelled) {
          setSummary(null);
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "有給情報の取得に失敗しました",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [employeeId, pin]);

  async function submit() {
    if (!summary) return;
    setSubmitting(true);
    setError(null);
    setWarning(null);

    try {
      const res = await fetch("/api/kiosk/paid-leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          pin,
          leaveDateKey,
          days,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        warning?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "有給の登録に失敗しました");
      }
      if (data.warning) setWarning(data.warning);
      onSuccess(data.message ?? "有給を登録しました");
      onBack();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "有給の登録に失敗しました",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const balanceDays = summary?.balanceDays ?? 0;
  const canSubmit = Boolean(summary) && balanceDays >= days && !submitting;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        打刻メニューに戻る
      </button>

      <h2 className="text-xl font-semibold">有給の取得登録</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {employeeName}さん — PIN確認済み。登録すると管理画面の有給一覧に反映されます。
      </p>

      {loading && (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          読み込み中…
        </p>
      )}

      {error && (
        <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {warning && (
        <div className="mt-4 rounded-xl border border-amber-300/50 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {warning}
        </div>
      )}

      {summary && !loading && (
        <>
          <div className="mt-6 rounded-xl border border-primary/20 bg-accent px-4 py-4">
            <p className="text-xs text-muted-foreground">現在の残数</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-primary">
              {formatLeaveDaysShort(balanceDays)}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              付与 {formatLeaveDaysShort(summary.grantedDays)} / 取得済{" "}
              {formatLeaveDaysShort(summary.usedDays)}
            </p>
          </div>

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-2 block text-xs text-muted-foreground">
                取得日
              </span>
              <Input
                type="date"
                value={leaveDateKey}
                min={summary.minLeaveDate}
                max={summary.maxLeaveDate}
                onChange={(event) => setLeaveDateKey(event.target.value)}
                className="h-12 text-base"
              />
            </label>

            <div>
              <span className="mb-2 block text-xs text-muted-foreground">
                取得単位
              </span>
              <div className="grid grid-cols-2 gap-2">
                {PAID_LEAVE_UNIT_DAYS.map((unit) => {
                  const selected = days === unit;
                  const label = unit === 0.5 ? "半休（0.5日）" : "1日";
                  return (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setDays(unit)}
                      className={cn(
                        "flex items-center justify-center gap-2 rounded-xl border px-3 py-4 text-sm font-medium transition-colors",
                        selected
                          ? "border-primary/40 bg-accent text-foreground"
                          : "border-border bg-card text-foreground/80 hover:bg-muted",
                      )}
                    >
                      {selected && (
                        <Check className="size-4 text-primary" strokeWidth={3} />
                      )}
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {balanceDays < days && (
              <p className="text-sm text-destructive">
                残数が足りません（残 {formatLeaveDaysShort(balanceDays)}）
              </p>
            )}

            {summary.recentUsages.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/30 px-4 py-3">
                <p className="text-xs font-medium text-muted-foreground">
                  最近の取得
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  {summary.recentUsages.map((item) => (
                    <li
                      key={item.leaveDate}
                      className="flex justify-between tabular-nums"
                    >
                      <span>{item.leaveDateLabel}</span>
                      <span className="text-muted-foreground">
                        {item.daysLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submit()}
            className="mt-8 w-full rounded-xl bg-primary py-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? "登録中…" : "有給取得を登録する"}
          </button>
          <p className="mt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
            付与・削除はオーナーの有給管理から行います。登録の取り消しが必要な場合はオーナーへ連絡してください。
          </p>
        </>
      )}
    </div>
  );
}
