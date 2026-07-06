"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type {
  AttendanceDayDetail,
  AttendanceTimelineBlock,
} from "@/lib/admin/attendance-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminStore } from "@/lib/admin/types";

function emptyWorkBlock(storeId: string): AttendanceTimelineBlock {
  return { kind: "work", storeId, start: "09:00", end: "18:00" };
}

function emptyMoveBlock(toStoreId: string): AttendanceTimelineBlock {
  return { kind: "move", toStoreId, start: "12:00", end: "12:30" };
}

export function SegmentAttendanceEditor({
  employeeId,
  workDate,
  stores,
  defaultStoreId,
  onCancel,
}: {
  employeeId: string;
  workDate: string;
  stores: AdminStore[];
  defaultStoreId: string;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<AttendanceDayDetail | null>(null);
  const [blocks, setBlocks] = useState<AttendanceTimelineBlock[]>([]);
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(
      `/api/admin/attendance/day?employeeId=${encodeURIComponent(employeeId)}&workDate=${encodeURIComponent(workDate)}`,
    )
      .then(async (res) => {
        const data = (await res.json()) as {
          detail?: AttendanceDayDetail;
          error?: string;
        };
        if (!res.ok || !data.detail) {
          throw new Error(data.error ?? "詳細の取得に失敗しました");
        }
        if (!cancelled) {
          setDetail(data.detail);
          setBlocks(
            data.detail.blocks.length > 0
              ? data.detail.blocks
              : [emptyWorkBlock(defaultStoreId)],
          );
          setBreakMinutes(data.detail.breakMinutes);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setFeedback(
            error instanceof Error ? error.message : "詳細の取得に失敗しました",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [employeeId, workDate, defaultStoreId]);

  function updateBlock(index: number, next: AttendanceTimelineBlock) {
    setBlocks((current) => current.map((block, i) => (i === index ? next : block)));
  }

  function addMoveAfterWork(index: number) {
    const block = blocks[index];
    if (block?.kind !== "work") return;
    const nextStore =
      stores.find((store) => store.id !== block.storeId)?.id ?? defaultStoreId;
    setBlocks((current) => [
      ...current.slice(0, index + 1),
      emptyMoveBlock(nextStore),
      emptyWorkBlock(nextStore),
      ...current.slice(index + 1),
    ]);
  }

  function removeBlock(index: number) {
    setBlocks((current) => current.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/attendance/segment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          workDate,
          blocks,
          breakMinutes,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback(data.error ?? "保存に失敗しました");
        return;
      }
      setFeedback(data.message ?? "保存しました");
      router.refresh();
      onCancel?.();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">読み込み中…</p>;
  }

  if (detail?.isActive) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        退勤前は詳細修正できません。勤務中は「店舗・出社」から修正してください。
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-xs text-muted-foreground">
        退勤後の詳細修正です。店舗ごとの勤務時間と移動を編集できます。
      </p>

      <label className="block max-w-[10rem] space-y-1 text-xs">
        <span className="text-muted-foreground">休憩時間（分）</span>
        <Input
          type="number"
          min={0}
          max={120}
          step={1}
          value={breakMinutes}
          onChange={(event) =>
            setBreakMinutes(
              Math.max(0, Math.min(120, Number(event.target.value) || 0)),
            )
          }
        />
      </label>

      <div className="space-y-3">
        {blocks.map((block, index) => (
          <div
            key={`${block.kind}-${index}`}
            className="rounded-xl border border-border bg-card p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">
                {block.kind === "work" ? "勤務" : "移動"}
              </p>
              {blocks.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => removeBlock(index)}
                >
                  削除
                </Button>
              )}
            </div>

            {block.kind === "work" ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">店舗</span>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={block.storeId}
                    onChange={(event) =>
                      updateBlock(index, {
                        ...block,
                        storeId: event.target.value,
                      })
                    }
                  >
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">開始</span>
                  <Input
                    type="time"
                    value={block.start}
                    onChange={(event) =>
                      updateBlock(index, { ...block, start: event.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">終了</span>
                  <Input
                    type="time"
                    value={block.end}
                    onChange={(event) =>
                      updateBlock(index, { ...block, end: event.target.value })
                    }
                  />
                </label>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">移動先</span>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={block.toStoreId}
                    onChange={(event) =>
                      updateBlock(index, {
                        ...block,
                        toStoreId: event.target.value,
                      })
                    }
                  >
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">移動開始</span>
                  <Input
                    type="time"
                    value={block.start}
                    onChange={(event) =>
                      updateBlock(index, { ...block, start: event.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">到着</span>
                  <Input
                    type="time"
                    value={block.end}
                    onChange={(event) =>
                      updateBlock(index, { ...block, end: event.target.value })
                    }
                  />
                </label>
              </div>
            )}

            {block.kind === "work" &&
              index === blocks.length - 1 &&
              blocks.filter((item) => item.kind === "work").length === 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => addMoveAfterWork(index)}
                >
                  移動を追加
                </Button>
              )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={submitting}>
          {submitting ? "保存中…" : "詳細修正を保存"}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            キャンセル
          </Button>
        )}
      </div>

      {feedback && (
        <p
          className={`text-xs ${feedback.includes("失敗") || feedback.includes("エラー") || feedback.includes("できません") ? "text-destructive" : "text-muted-foreground"}`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
