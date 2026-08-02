"use client";

import { Minus, Plus } from "lucide-react";

import { minutesToDisplay } from "@/lib/corrections";
import { cn } from "@/lib/utils";

type TimeAdjusterProps = {
  label: string;
  valueMinutes: number;
  onChange: (minutes: number) => void;
  isDuration?: boolean;
  min: number;
  max: number;
  step: number;
  variant?: "kiosk" | "admin";
};

export function TimeAdjuster({
  label,
  valueMinutes,
  onChange,
  isDuration = false,
  min,
  max,
  step,
  variant = "kiosk",
}: TimeAdjusterProps) {
  const isKiosk = variant === "kiosk";
  const showZeroShortcut = isDuration && min === 0;

  function adjust(delta: number) {
    const next = Math.min(max, Math.max(min, valueMinutes + delta));
    onChange(next);
  }

  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        isKiosk
          ? "border-border bg-card ring-1 ring-foreground/5"
          : "border-border bg-muted/30",
      )}
    >
      <p className="mb-3 text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => adjust(-step)}
          disabled={valueMinutes <= min}
          className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground transition-colors hover:bg-accent disabled:opacity-30"
          aria-label={`${label}を${step}分減らす`}
        >
          <Minus className="size-6" />
        </button>
        <div className="min-w-[5rem] text-center">
          <p className="text-3xl font-semibold text-foreground tabular-nums">
            {minutesToDisplay(valueMinutes, isDuration)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">±{step}分</p>
        </div>
        <button
          type="button"
          onClick={() => adjust(step)}
          disabled={valueMinutes >= max}
          className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground transition-colors hover:bg-accent disabled:opacity-30"
          aria-label={`${label}を${step}分増やす`}
        >
          <Plus className="size-6" />
        </button>
      </div>
      {showZeroShortcut && (
        <button
          type="button"
          onClick={() => onChange(0)}
          disabled={valueMinutes === 0}
          className={cn(
            "mt-3 w-full rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
            valueMinutes === 0
              ? "cursor-default border-primary/30 bg-accent text-foreground"
              : "border-border bg-background text-foreground/80 hover:bg-muted",
          )}
        >
          休憩なし（0分）
        </button>
      )}
    </div>
  );
}

type ValueDiffProps = {
  fieldLabel: string;
  before: string;
  after: string;
  variant?: "kiosk" | "admin";
};

export function ValueDiff({
  fieldLabel,
  before,
  after,
  variant = "admin",
}: ValueDiffProps) {
  const changed = before !== after;

  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-lg px-4 py-3 text-sm",
        variant === "kiosk" ? "bg-muted/60" : "bg-muted/40",
      )}
    >
      <span className="text-muted-foreground">{fieldLabel}</span>
      <span className="tabular-nums">
        {changed ? (
          <>
            <span className="text-muted-foreground line-through">{before}</span>
            <span className="mx-2 text-muted-foreground/50">→</span>
            <span className="font-semibold text-primary">{after}</span>
          </>
        ) : (
          <span className="text-foreground">{before}</span>
        )}
      </span>
    </div>
  );
}
