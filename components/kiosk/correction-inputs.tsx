"use client";

import { Minus, Plus } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function minutesToTimeInputValue(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseTimeInputValue(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || m >= 60 || h >= 24) return null;
  return h * 60 + m;
}

function clampMinutes(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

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
    onChange(clampMinutes(valueMinutes + delta, min, max));
  }

  function applyMinutes(next: number) {
    onChange(clampMinutes(next, min, max));
  }

  const inputClassName = cn(
    "tabular-nums text-center font-semibold",
    isKiosk ? "h-14 text-2xl" : "h-10 text-lg",
  );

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
        <div className="min-w-0 flex-1">
          {isDuration ? (
            <div className="relative">
              <Input
                type="number"
                min={min}
                max={max}
                step={step}
                value={valueMinutes}
                onChange={(event) =>
                  applyMinutes(Number(event.target.value) || 0)
                }
                className={cn(inputClassName, "pr-10")}
                aria-label={`${label}（分）`}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                分
              </span>
            </div>
          ) : (
            <Input
              type="time"
              value={minutesToTimeInputValue(valueMinutes)}
              onChange={(event) => {
                const parsed = parseTimeInputValue(event.target.value);
                if (parsed !== null) applyMinutes(parsed);
              }}
              className={inputClassName}
              aria-label={label}
            />
          )}
          <p className="mt-1 text-center text-[11px] text-muted-foreground">
            直接入力 · ±{step}分
          </p>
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
