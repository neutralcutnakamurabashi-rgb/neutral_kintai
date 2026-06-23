import { AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";

import type { KioskTodayLog } from "@/lib/kiosk/today-log";
import { cn } from "@/lib/utils";

const statusStyles: Record<
  KioskTodayLog["status"],
  { badge: string; dot: string }
> = {
  working: {
    badge: "bg-emerald-100 text-emerald-900",
    dot: "bg-emerald-500",
  },
  on_break: {
    badge: "bg-amber-100 text-amber-950",
    dot: "bg-amber-500",
  },
  moving: {
    badge: "bg-sky-100 text-sky-900",
    dot: "bg-sky-500",
  },
  off: {
    badge: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  paid_leave: {
    badge: "bg-secondary text-secondary-foreground",
    dot: "bg-secondary-foreground",
  },
};

export function TodayPunchLog({
  log,
  loading,
}: {
  log: KioskTodayLog | null;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-border bg-card p-4 ring-1 ring-foreground/5">
        <p className="text-sm text-muted-foreground">今日の打刻を読み込み中…</p>
      </div>
    );
  }

  if (!log) return null;

  const styles = statusStyles[log.status];

  return (
    <div className="rounded-2xl border border-border bg-card p-4 ring-1 ring-foreground/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">今日の打刻（{log.workDateLabel}）</p>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                styles.badge,
              )}
            >
              <span className={cn("size-2 rounded-full", styles.dot)} />
              {log.statusLabel}
            </span>
          </div>
        </div>
        <Clock3 className="size-5 shrink-0 text-muted-foreground" />
      </div>

      {log.alert && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{log.alert}</span>
        </div>
      )}

      {log.entries.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {log.entries.map((entry, index) => (
            <li
              key={`${entry.time}-${entry.label}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-muted/40 px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">{entry.label}</p>
                {entry.detail && (
                  <p className="truncate text-xs text-muted-foreground">
                    {entry.detail}
                  </p>
                )}
              </div>
              <span className="shrink-0 font-semibold tabular-nums">{entry.time}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          まだ今日の打刻はありません
        </p>
      )}

      {log.entries.length > 0 && !log.alert && log.status !== "off" && (
        <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700">
          <CheckCircle2 className="size-4" />
          <span>打刻は記録されています</span>
        </div>
      )}
    </div>
  );
}
