"use client";

import Link from "next/link";

import {
  AdminShell,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatSalesYen } from "@/lib/sales/format";
import type { StoreMonthSalesDetail } from "@/lib/sales/store-daily";
import { weekdayIndex } from "@/lib/time/dates";
import { cn } from "@/lib/utils";

export function StoreSalesDetailClient({
  detail,
  serviceAccountEmail,
  prevHref,
  nextHref,
}: {
  detail: StoreMonthSalesDetail;
  serviceAccountEmail: string | null;
  prevHref: string;
  nextHref: string | null;
}) {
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
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard
                label={`${detail.monthLabel}の合計売上`}
                value={formatSalesYen(detail.monthAmount)}
              />
              <StatCard
                label={`${detail.monthLabel}の合計客数`}
                value={`${detail.monthCustomers.toLocaleString("ja-JP")} 名`}
              />
            </div>

            <SectionBlock title="日別売上">
              <p className="text-xs text-muted-foreground">
                各店舗の日別売上シートから読み込んでいます。累計はその月の1日からの合計です。
              </p>
              <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        {["日付", "日売上", "客数", "累計"].map((header) => (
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
                        return (
                          <tr
                            key={row.dateKey}
                            className={cn(
                              "border-b border-border/60 last:border-0",
                              isToday && "bg-muted/40",
                            )}
                          >
                            <td
                              className={cn(
                                "px-4 py-2.5",
                                weekday === 0 && "text-red-600",
                                weekday === 6 && "text-blue-700",
                              )}
                            >
                              {row.dateLabel}
                              {isToday && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  本日
                                </span>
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
