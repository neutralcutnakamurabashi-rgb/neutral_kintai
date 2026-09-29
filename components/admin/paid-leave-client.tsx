"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  AdminShell,
  DataTable,
  SectionBlock,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  PaidLeaveEmployeeDetail,
  PaidLeaveEmployeeOverview,
} from "@/lib/admin/paid-leave-service";
import { formatLeaveDaysShort } from "@/lib/paid-leave/format";
import { cn } from "@/lib/utils";

function todayKey(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(
    new Date(),
  );
}

function BalanceBadge({ days }: { days: number }) {
  const variant =
    days <= 0 ? "destructive" : days <= 2 ? "warning" : "secondary";
  return (
    <Badge variant={variant}>
      残 {formatLeaveDaysShort(days)}
    </Badge>
  );
}

export function PaidLeaveClient({
  overview,
  periodLabel,
  isOwner,
  initialEmployeeId,
  selfEmployeeId = null,
  selfUsageMinDate,
  selfUsageMaxDate,
}: {
  overview: PaidLeaveEmployeeOverview[];
  periodLabel: string;
  isOwner: boolean;
  initialEmployeeId?: string | null;
  selfEmployeeId?: string | null;
  selfUsageMinDate?: string;
  selfUsageMaxDate?: string;
}) {
  const router = useRouter();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    initialEmployeeId ?? overview[0]?.employeeId ?? null,
  );
  const [detail, setDetail] = useState<PaidLeaveEmployeeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [grantDate, setGrantDate] = useState(todayKey());
  const [grantDays, setGrantDays] = useState("10");
  const [grantNote, setGrantNote] = useState("");

  const [usageDate, setUsageDate] = useState(todayKey());
  const [usageDays, setUsageDays] = useState("1");
  const [usageNote, setUsageNote] = useState("");

  const canRegisterSelfUsage = !isOwner && Boolean(selfEmployeeId);

  useEffect(() => {
    if (canRegisterSelfUsage && selfEmployeeId) {
      setSelectedEmployeeId(selfEmployeeId);
    }
  }, [canRegisterSelfUsage, selfEmployeeId]);

  useEffect(() => {
    if (!selectedEmployeeId) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setError(null);

    fetch(`/api/admin/paid-leave/${encodeURIComponent(selectedEmployeeId)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          detail?: PaidLeaveEmployeeDetail;
          error?: string;
        };
        if (!res.ok || !data.detail) {
          throw new Error(data.error ?? "詳細の取得に失敗しました");
        }
        if (!cancelled) setDetail(data.detail);
      })
      .catch((fetchError) => {
        if (!cancelled) {
          setDetail(null);
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "詳細の取得に失敗しました",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedEmployeeId, refreshKey]);

  function refreshPage() {
    setRefreshKey((value) => value + 1);
    router.refresh();
  }

  async function submitGrant(initialBalance = false) {
    if (!selectedEmployeeId) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    setWarning(null);

    try {
      const res = await fetch("/api/admin/paid-leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "grant",
          employeeId: selectedEmployeeId,
          date: grantDate,
          days: Number(grantDays),
          note: initialBalance ? "初期残数" : grantNote || null,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "付与に失敗しました");
      setMessage(data.message ?? "付与しました");
      if (initialBalance) setGrantNote("");
      refreshPage();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "付与に失敗しました",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submitUsage(targetEmployeeId: string) {
    if (!targetEmployeeId) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    setWarning(null);

    try {
      const res = await fetch("/api/admin/paid-leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "usage",
          employeeId: targetEmployeeId,
          date: usageDate,
          days: Number(usageDays),
          note: usageNote || null,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        warning?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "取得登録に失敗しました");
      setMessage(data.message ?? "取得を登録しました");
      setWarning(data.warning ?? null);
      refreshPage();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "取得登録に失敗しました",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteRecord(kind: "grant" | "usage", id: string) {
    if (!confirm("この記録を削除しますか？")) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    setWarning(null);

    try {
      const res = await fetch(
        `/api/admin/paid-leave/records/${encodeURIComponent(id)}?kind=${kind}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "削除に失敗しました");
      setMessage(data.message ?? "削除しました");
      refreshPage();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "削除に失敗しました",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const selectedOverview = overview.find(
    (item) => item.employeeId === selectedEmployeeId,
  );

  return (
    <AdminShell
      title="有給管理"
      description={
        isOwner
          ? "付与・取得・残数の管理（GAS連携は未対応）"
          : canRegisterSelfUsage
            ? "残数の確認と、自分の有給取得の登録ができます"
            : "付与・取得・残数の閲覧（登録はオーナーのみ）"
      }
      periodLabel={periodLabel}
    >
      <div className="space-y-6">
        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {message}
          </div>
        )}
        {warning && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            {warning}
          </div>
        )}

        <SectionBlock title="従業員一覧">
          <DataTable
            headers={["従業員", "店舗", "付与", "取得", "残数"]}
            rows={
              overview.length > 0
                ? overview.map((item) => [
                    <button
                      key={item.employeeId}
                      type="button"
                      onClick={() => setSelectedEmployeeId(item.employeeId)}
                      className={cn(
                        "rounded-md px-1 py-0.5 text-left font-medium transition-colors hover:text-primary",
                        selectedEmployeeId === item.employeeId &&
                          "text-primary underline-offset-4 hover:underline",
                      )}
                    >
                      {item.employeeName}
                    </button>,
                    item.homeStoreName,
                    formatLeaveDaysShort(item.grantedDays),
                    formatLeaveDaysShort(item.usedDays),
                    <BalanceBadge key={`${item.employeeId}-balance`} days={item.balanceDays} />,
                  ])
                : [["（データなし）", "—", "—", "—", "—"]]
            }
          />
        </SectionBlock>

        {selectedEmployeeId && (
          <>
            <SectionBlock
              title={
                selectedOverview
                  ? `${selectedOverview.employeeName} の有給`
                  : "有給詳細"
              }
            >
              {detailLoading ? (
                <p className="text-sm text-muted-foreground">読み込み中…</p>
              ) : detail ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-muted/40 px-4 py-3">
                    <p className="text-xs text-muted-foreground">付与合計</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {formatLeaveDaysShort(detail.grantedDays)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/40 px-4 py-3">
                    <p className="text-xs text-muted-foreground">取得合計</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {formatLeaveDaysShort(detail.usedDays)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-primary/5 px-4 py-3 ring-1 ring-primary/10">
                    <p className="text-xs text-muted-foreground">残数</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {formatLeaveDaysShort(detail.balanceDays)}
                    </p>
                  </div>
                </div>
              ) : null}
            </SectionBlock>

            {isOwner && (
              <div className="grid gap-6 lg:grid-cols-2">
                <SectionBlock title="付与を登録">
                  <div className="space-y-4">
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 ring-1 ring-foreground/10">
                      <p className="text-sm font-medium">初回セットアップ</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        既存の有給残数がある場合のみ使います。メモは自動で「初期残数」と記録されます。
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="text-muted-foreground">基準日</span>
                          <Input
                            type="date"
                            value={grantDate}
                            onChange={(e) => setGrantDate(e.target.value)}
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-muted-foreground">残日数</span>
                          <Input
                            type="number"
                            min="0.5"
                            step="0.5"
                            value={grantDays}
                            onChange={(e) => setGrantDays(e.target.value)}
                          />
                        </label>
                      </div>
                      <Button
                        type="button"
                        className="mt-3"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => void submitGrant(true)}
                      >
                        初期残数を登録
                      </Button>
                    </div>

                    <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                      <p className="text-sm font-medium">通常の付与</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        年次付与や調整に使います。
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="text-muted-foreground">付与日</span>
                          <Input
                            type="date"
                            value={grantDate}
                            onChange={(e) => setGrantDate(e.target.value)}
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-muted-foreground">日数</span>
                          <Input
                            type="number"
                            min="0.5"
                            step="0.5"
                            value={grantDays}
                            onChange={(e) => setGrantDays(e.target.value)}
                          />
                        </label>
                      </div>
                      <label className="mt-3 block space-y-1 text-xs">
                        <span className="text-muted-foreground">メモ</span>
                        <Input
                          value={grantNote}
                          onChange={(e) => setGrantNote(e.target.value)}
                          placeholder="例: 2026年度付与"
                        />
                      </label>
                      <Button
                        type="button"
                        className="mt-3"
                        disabled={submitting}
                        onClick={() => void submitGrant(false)}
                      >
                        付与を登録
                      </Button>
                    </div>
                  </div>
                </SectionBlock>

                <SectionBlock title="取得を登録">
                  <div className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1 text-xs">
                        <span className="text-muted-foreground">取得日</span>
                        <Input
                          type="date"
                          value={usageDate}
                          onChange={(e) => setUsageDate(e.target.value)}
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-muted-foreground">種別</span>
                        <select
                          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                          value={usageDays}
                          onChange={(e) => setUsageDays(e.target.value)}
                        >
                          <option value="1">1日</option>
                          <option value="0.5">半休（0.5日）</option>
                        </select>
                      </label>
                    </div>
                    <label className="block space-y-1 text-xs">
                      <span className="text-muted-foreground">メモ（任意）</span>
                      <Input
                        value={usageNote}
                        onChange={(e) => setUsageNote(e.target.value)}
                        placeholder="例: 私用"
                      />
                    </label>
                    <Button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void submitUsage(selectedEmployeeId ?? "")
                      }
                    >
                      取得を登録
                    </Button>
                  </div>
                </SectionBlock>
              </div>
            )}

            {canRegisterSelfUsage && selfEmployeeId && (
              <SectionBlock title="自分の有給取得を登録">
                <div className="space-y-4 rounded-xl border border-primary/20 bg-primary/5 p-4 ring-1 ring-foreground/10">
                  <p className="text-xs text-muted-foreground">
                    登録すると一覧・月次勤怠に反映されます。取り消しが必要な場合はオーナーへ連絡してください。
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs">
                      <span className="text-muted-foreground">取得日</span>
                      <Input
                        type="date"
                        value={usageDate}
                        min={selfUsageMinDate}
                        max={selfUsageMaxDate}
                        onChange={(e) => setUsageDate(e.target.value)}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-muted-foreground">種別</span>
                      <select
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                        value={usageDays}
                        onChange={(e) => setUsageDays(e.target.value)}
                      >
                        <option value="1">1日</option>
                        <option value="0.5">半休（0.5日）</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span className="text-muted-foreground">メモ（任意）</span>
                    <Input
                      value={usageNote}
                      onChange={(e) => setUsageNote(e.target.value)}
                      placeholder="例: 私用"
                    />
                  </label>
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitUsage(selfEmployeeId)}
                  >
                    自分の取得を登録
                  </Button>
                </div>
              </SectionBlock>
            )}

            {!isOwner && !canRegisterSelfUsage && (
              <p className="text-sm text-muted-foreground">
                付与・取得の登録はオーナーのみ実行できます。閲覧のみ可能です。
              </p>
            )}

            {detail && !detailLoading && (
              <div className="grid gap-6 lg:grid-cols-2">
                <SectionBlock title="付与履歴">
                  <DataTable
                    headers={["付与日", "日数", "メモ", ...(isOwner ? ["操作"] : [])]}
                    rows={
                      detail.grants.length > 0
                        ? detail.grants.map((item) => [
                            item.grantDateLabel,
                            item.daysLabel,
                            item.note ?? "—",
                            ...(isOwner
                              ? [
                                  <Button
                                    key={item.id}
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={submitting}
                                    onClick={() =>
                                      void deleteRecord("grant", item.id)
                                    }
                                  >
                                    削除
                                  </Button>,
                                ]
                              : []),
                          ])
                        : [["（なし）", "—", "—", ...(isOwner ? ["—"] : [])]]}
                  />
                </SectionBlock>

                <SectionBlock title="取得履歴">
                  <DataTable
                    headers={["取得日", "日数", "メモ", ...(isOwner ? ["操作"] : [])]}
                    rows={
                      detail.usages.length > 0
                        ? detail.usages.map((item) => [
                            item.leaveDateLabel,
                            item.daysLabel,
                            item.note ?? "—",
                            ...(isOwner
                              ? [
                                  <Button
                                    key={item.id}
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={submitting}
                                    onClick={() =>
                                      void deleteRecord("usage", item.id)
                                    }
                                  >
                                    削除
                                  </Button>,
                                ]
                              : []),
                          ])
                        : [["（なし）", "—", "—", ...(isOwner ? ["—"] : [])]]}
                  />
                </SectionBlock>
              </div>
            )}
          </>
        )}
      </div>
    </AdminShell>
  );
}
