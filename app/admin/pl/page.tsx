import Link from "next/link";

import {
  requireAdminSession,
  getClosingPeriod,
  getClosingPeriodById,
  listClosingPeriodsForNav,
} from "@/lib/admin/context";
import {
  getAdminStores,
  getPlSummaries,
  getPlSummariesForRange,
} from "@/lib/admin/queries";
import type { StorePlSummary } from "@/lib/admin/types";
import { PlExportButton } from "@/components/admin/pl-export-button";
import {
  AdminShell,
  DataTable,
  SectionBlock,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatYen } from "@/lib/payroll/format";
import { buildPlStoreTotals, regularPlHours, sumPlRows } from "@/lib/pl/summary";
import { getCalendarMonthRange, shiftMonthKey } from "@/lib/monthly/period";
import { cn } from "@/lib/utils";

function formatPlYen(value: number | null | undefined): string {
  return value == null ? "—" : formatYen(value);
}

type PlTab = "closing" | "calendar";

function tabHref(tab: PlTab, monthKey: string): string {
  return tab === "calendar"
    ? `/admin/pl?period=calendar&month=${monthKey}`
    : "/admin/pl?period=closing";
}

function closingPeriodHref(periodId: string): string {
  return `/admin/pl?period=closing&periodId=${periodId}`;
}

export default async function PlPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; month?: string; periodId?: string }>;
}) {
  const session = await requireAdminSession();
  const params = await searchParams;
  const tab: PlTab = params.period === "calendar" ? "calendar" : "closing";

  const stores = await getAdminStores(session);

  let periodLabel: string;
  let periodDescription: string;
  let plSummaries: StorePlSummary[];
  let source: "closed" | "live";
  let calendarMonthKey: string;
  let closingNav: { prevId: string | null; nextId: string | null } | null =
    null;

  if (tab === "calendar") {
    const range = getCalendarMonthRange(params.month);
    calendarMonthKey = range.monthKey;
    periodLabel = range.label;
    periodDescription = `${range.label}（暦月・1日〜末日）の店舗別稼働時間`;
    plSummaries = await getPlSummariesForRange(
      session,
      range.startDate,
      range.endDate,
    );
    source = "live";
  } else {
    calendarMonthKey = getCalendarMonthRange().monthKey;
    const periods = await listClosingPeriodsForNav();
    const requested = params.periodId
      ? await getClosingPeriodById(params.periodId)
      : null;
    const period = requested ?? (await getClosingPeriod());

    const index = periods.findIndex((item) => item.id === period.id);
    closingNav = {
      prevId: index > 0 ? periods[index - 1].id : null,
      nextId:
        index >= 0 && index < periods.length - 1
          ? periods[index + 1].id
          : null,
    };

    periodLabel = period.label;
    periodDescription = `締め期間 ${period.label}（21日〜翌20日）の店舗別稼働時間`;
    const result = await getPlSummaries(session, period);
    plSummaries = result.rows;
    source = result.source;
  }

  const storeTotals = buildPlStoreTotals(
    stores.map((store) => store.name),
    plSummaries,
  );
  const grandTotal = sumPlRows(plSummaries);

  const byStore = stores.map((store) => {
    const rows = plSummaries.filter((row) => row.storeName === store.name);
    return { store, rows, totals: sumPlRows(rows) };
  });

  return (
    <AdminShell
      title="PL用店舗別出力"
      description="人件費配分用 — 時間内・時間外・総労働時間・移動時間・人件費"
      periodLabel={periodLabel}
      actions={
        <PlExportButton rows={plSummaries} periodLabel={periodLabel} />
      }
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex overflow-hidden rounded-lg ring-1 ring-foreground/10">
            <Link
              href={tabHref("closing", calendarMonthKey)}
              className={cn(
                "px-3 py-1.5 text-sm transition-colors",
                tab === "closing"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card hover:bg-muted/40",
              )}
            >
              締め期間（21〜20日）
            </Link>
            <Link
              href={tabHref("calendar", calendarMonthKey)}
              className={cn(
                "px-3 py-1.5 text-sm transition-colors",
                tab === "calendar"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card hover:bg-muted/40",
              )}
            >
              暦月（損益計算書用）
            </Link>
          </div>

          {tab === "calendar" && (
            <div className="flex items-center gap-2">
              <Link
                href={tabHref("calendar", shiftMonthKey(calendarMonthKey, -1))}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                ← 前月
              </Link>
              <span className="text-sm font-medium tabular-nums">
                {periodLabel}
              </span>
              <Link
                href={tabHref("calendar", shiftMonthKey(calendarMonthKey, 1))}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                翌月 →
              </Link>
            </div>
          )}

          {tab === "closing" && closingNav && (
            <div className="flex items-center gap-2">
              {closingNav.prevId ? (
                <Link
                  href={closingPeriodHref(closingNav.prevId)}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  ← 前の期間
                </Link>
              ) : (
                <span
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "pointer-events-none opacity-40",
                  )}
                >
                  ← 前の期間
                </span>
              )}
              <span className="text-sm font-medium tabular-nums">
                {periodLabel}
              </span>
              {closingNav.nextId ? (
                <Link
                  href={closingPeriodHref(closingNav.nextId)}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  次の期間 →
                </Link>
              ) : (
                <span
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "pointer-events-none opacity-40",
                  )}
                >
                  次の期間 →
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{periodDescription}。</span>
          <span>
            アルバイトは時間×時給。1店舗のみの正社員は基本給+社保+交通費。伊関は時給1,995円。
          </span>
          {tab === "closing" && (
            <>
              <Badge variant={source === "closed" ? "success" : "outline"}>
                {source === "closed" ? "確定データ" : "リアルタイム集計"}
              </Badge>
              {source === "live" && (
                <span>月次確定後は確定値に切り替わります。</span>
              )}
            </>
          )}
        </div>

        <SectionBlock title="店舗別合計">
          <DataTable
            headers={["店舗", "時間内", "時間外", "総労働時間", "移動時間", "人件費"]}
            rows={
              storeTotals.length > 0
                ? [
                    ...storeTotals.map((item) => [
                      item.storeName,
                      `${item.regularHours}h`,
                      `${item.overtimeHours}h`,
                      `${item.workHours}h`,
                      `${item.moveHours}h`,
                      formatPlYen(item.laborCostYen),
                    ]),
                    [
                      <span key="grand" className="font-semibold">
                        全店舗合計
                      </span>,
                      <span key="grand-regular" className="font-semibold tabular-nums">
                        {grandTotal.regularHours}h
                      </span>,
                      <span key="grand-overtime" className="font-semibold tabular-nums">
                        {grandTotal.overtimeHours}h
                      </span>,
                      <span key="grand-work" className="font-semibold tabular-nums">
                        {grandTotal.workHours}h
                      </span>,
                      <span key="grand-move" className="font-semibold tabular-nums">
                        {grandTotal.moveHours}h
                      </span>,
                      <span key="grand-labor" className="font-semibold tabular-nums">
                        {formatPlYen(grandTotal.laborCostYen)}
                      </span>,
                    ],
                  ]
                : [["（データなし）", "—", "—", "—", "—", "—"]]
            }
          />
        </SectionBlock>

        <SectionBlock title="全データ一覧">
          <DataTable
            headers={["従業員", "店舗", "時間内", "時間外", "総労働時間", "移動時間", "人件費"]}
            rows={
              plSummaries.length > 0
                ? plSummaries.map((row) => [
                    row.employeeName,
                    row.storeName,
                    `${regularPlHours(row.workHours, row.overtimeHours)}h`,
                    `${row.overtimeHours}h`,
                    `${row.workHours}h`,
                    `${row.moveHours}h`,
                    formatPlYen(row.laborCostYen),
                  ])
                : [["（データなし）", "—", "—", "—", "—", "—", "—"]]
            }
          />
        </SectionBlock>

        {byStore.map(({ store, rows, totals }) => (
          <SectionBlock key={store.id} title={store.name}>
            <DataTable
              headers={["従業員", "時間内", "時間外", "総労働時間", "移動時間", "人件費"]}
              rows={
                rows.length > 0
                  ? [
                      ...rows.map((row) => [
                        row.employeeName,
                        `${regularPlHours(row.workHours, row.overtimeHours)}h`,
                        `${row.overtimeHours}h`,
                        `${row.workHours}h`,
                        `${row.moveHours}h`,
                        formatPlYen(row.laborCostYen),
                      ]),
                      [
                        <span key={`${store.id}-total`} className="font-semibold">
                          店舗合計
                        </span>,
                        <span
                          key={`${store.id}-regular`}
                          className="font-semibold tabular-nums"
                        >
                          {totals.regularHours}h
                        </span>,
                        <span
                          key={`${store.id}-overtime`}
                          className="font-semibold tabular-nums"
                        >
                          {totals.overtimeHours}h
                        </span>,
                        <span
                          key={`${store.id}-work`}
                          className="font-semibold tabular-nums"
                        >
                          {totals.workHours}h
                        </span>,
                        <span
                          key={`${store.id}-move`}
                          className="font-semibold tabular-nums"
                        >
                          {totals.moveHours}h
                        </span>,
                        <span
                          key={`${store.id}-labor`}
                          className="font-semibold tabular-nums"
                        >
                          {formatPlYen(totals.laborCostYen)}
                        </span>,
                      ],
                    ]
                  : [["（データなし）", "—", "—", "—", "—", "—"]]
              }
            />
          </SectionBlock>
        ))}
      </div>
    </AdminShell>
  );
}
