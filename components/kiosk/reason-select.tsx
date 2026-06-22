"use client";

import { Check } from "lucide-react";

import type { CorrectionReasonId } from "@/lib/corrections";
import { correctionReasonOptions } from "@/lib/corrections";
import { cn } from "@/lib/utils";

export function ReasonSelect({
  value,
  onChange,
}: {
  value: CorrectionReasonId | null;
  onChange: (id: CorrectionReasonId) => void;
}) {
  return (
    <div className="space-y-2">
      {correctionReasonOptions.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium transition-colors",
              selected
                ? "border-primary/40 bg-accent text-foreground"
                : "border-border bg-card text-foreground/80 hover:bg-muted",
            )}
          >
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded border",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background",
              )}
            >
              {selected && <Check className="size-3" strokeWidth={3} />}
            </span>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
