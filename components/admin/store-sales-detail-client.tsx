"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  AdminShell,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatSalesYen } from "@/lib/sales/format";
import type { StoreMonthSalesDetail } from "@/lib/sales/store-daily";
import { weekdayIndex } from "@/lib/time/dates";
import { cn } from "@/lib/utils";

function closedLabel(row: StoreMonthSalesDetail["rows"][number]): string | null {
  if (!row.isClosed) return row.isOverride ? "営業（変更）" : null;
  if (row.holidayName) {
    return row.isOverride ? `定休・${row.holidayName}（変更）` : `定休・${row.holidayName}`;
  }
  return row.isOverride ? "定休（変更）" : "定休";
}

export function StoreSalesDetailClient({
  detail,
  serviceAccountEmail,
  prevHref,
  nextHref,
  isOwner,
}: {
  detail: StoreMonthSalesDetail;
  serviceAccountEmail: string | null;
  prevHref: string;
  nextHref: string | null;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [savingDate, setSavingDate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggleClosed(dateKey: string, nextClosed: boolean) {
    setError(null);
    setSavingDate(dateKey);
    try {
      const response = await fetch(
        `/api/admin/sales/stores/${detail.storeId}/closed-days`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dateKey, isClosed: nextClosed }),
        },
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "定休日の更新に失敗しました");
        return;
      }
      router.refresh();
    } catch {
      setError("定休日の更新に失敗しました");
    } finally {
      setSavingDate(null);
    }
  }

  return (
    <AdminShell
      title={`${detail.storeName}の売上`}
      description={`${detail.monthLabel}の日別売上（1日〜月末）`}
      periodLabel={detail.monthLabel}
      actions={
        <Link href="/admin/sales">
          <Button variant="outline" size="sm">
            一覧へ戻る
          </Button>
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Link
            href={prevHref}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            ← 前の月
          </Link>
          <span className="text-sm font-medium tabular-nums">
            {detail.monthLabel}
          </span>
          {nextHref ? (
            <Link
              href={nextHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              次の月 →
            </Link>
          ) : (
            <span
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "pointer-events-none opacity-40",
              )}
            >
              次の月 →
            </span>
          )}
        </div>

        {detail.sourceError ? (
          <p className="rounded-xl bg-muted/30 px-4 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">
            {detail.sourceError}
          </p>
        ) : detail.error ? (
          <p className="rounded-xl bg-muted/30 px-4 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">
            {detail.error}
            {serviceAccountEmail && (
              <span className="mt-1 block text-xs">
                閲覧者として共有: {serviceAccountEmail}
              </span>
            )}
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label={`${detail.monthLabel}の合計売上`}
                value={formatSalesYen(detail.monthAmount)}
                sub={`${detail.monthCustomers.toLocaleString("ja-JP")} 名`}
              />
              <StatCard
                label="営業日平均"
                value={formatSalesYen(detail.forecast.averageAmount)}
                sub={`経過 ${detail.forecast.elapsedBusinessDays}日で割る`}
              />
              <StatCard
                label={`${detail.monthLabel}の予想売上`}
                value={formatSalesYen(detail.forecast.projectedAmount)}
                sub={`平均 × 営業日 ${detail.forecast.monthBusinessDays}日`}
              />
              <StatCard
                label="営業日"
                value={`${detail.forecast.elapsedBusinessDays} / ${detail.forecast.monthBusinessDays}日`}
                sub={
                  detail.forecast.remainingBusinessDays > 0
                    ? `あと${detail.forecast.remainingBusinessDays}日`
                    : "今月の営業日は終了"
                }
              />
            </div>
            <p className="text-xs text-muted-foreground">
              予想は「ここまでの売上 ÷ 経過した営業日 × その月の営業日」です。定休日の基本は
              {detail.forecast.ruleLabel}
              。
              {isOwner
                ? "表の「定休にする／営業にする」で、この月だけ変更できます。"
                : "この月の変更はオーナーが表から行います。"}
            </p>

            <SectionBlock title="日別売上">
              <p className="text-xs text-muted-foreground">
                各店舗の日別売上シートから読み込んでいます。累計はその月の1日からの合計です。定休の日は平均の日数に含めていません。
              </p>
              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}
              <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        {(isOwner
                          ? ["日付", "日売上", "客数", "累計", "営業日"]
                          : ["日付", "日売上", "客数", "累計"]
                        ).map((header) => (
                          <th
                            key={header}
                            className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.rows.map((row) => {
                        const weekday = weekdayIndex(row.dateKey);
                        const isToday = row.dateKey === detail.todayKey;
                        const label = closedLabel(row);
                        return (
                          <tr
                            key={row.dateKey}
                            className={cn(
                              "border-b border-border/60 last:border-0",
                              isToday && "bg-muted/40",
                              row.isClosed && "bg-muted/20 text-muted-foreground",
                            )}
                          >
                            <td
                              className={cn(
                                "px-4 py-2.5",
                                !row.isClosed && weekday === 0 && "text-red-600",
                                !row.isClosed && weekday === 6 && "text-blue-700",
                              )}
                            >
                              {row.dateLabel}
                              {isToday && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  本日
                                </span>
                              )}
                              {label && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {label}
                                </span>
                              )}
                              {row.isOverride && (
                                <Badge
                                  variant="warning"
                                  className="ml-2 align-middle"
                                >
                                  変更
                                </Badge>
                              )}
                            </td>
                            <td className="px-4 py-2.5 tabular-nums">
                              {formatSalesYen(row.amount)}
                            </td>
                            <td className="px-4 py-2.5 tabular-nums">
                              {row.customerCount.toLocaleString("ja-JP")} 名
                            </td>
                            <td className="px-4 py-2.5 tabular-nums">
                              {formatSalesYen(row.runningAmount)}
                            </td>
                            {isOwner && (
                              <td className="px-4 py-2.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={savingDate === row.dateKey}
                                  onClick={() =>
                                    toggleClosed(row.dateKey, !row.isClosed)
                                  }
                                >
                                  {savingDate === row.dateKey
                                    ? "更新中…"
                                    : row.isClosed
                                      ? "営業にする"
                                      : "定休にする"}
                                </Button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border bg-muted/40 font-medium">
                        <td className="px-4 py-2.5">合計</td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {formatSalesYen(detail.monthAmount)}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {detail.monthCustomers.toLocaleString("ja-JP")} 名
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {formatSalesYen(detail.monthAmount)}
                        </td>
                        {isOwner && <td className="px-4 py-2.5" />}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </SectionBlock>
          </>
        )}
      </div>
    </AdminShell>
  );
}
