import {
  AUTO_BREAK_MINUTES,
  REGULAR_MINUTES_PER_DAY,
} from "@/lib/time/constants";
import { minutesToDecimalHours } from "@/lib/time/compute-session";
import { diffMinutes, getJstDayBounds } from "@/lib/time/dates";
import type { ComputedWorkSession } from "@/lib/time/types";

export type ApprovedCorrection = {
  field: "CLOCK_IN" | "CLOCK_OUT" | "BREAK";
  afterMinutes: number;
};

function minutesToJstDate(workDateKey: string, minutes: number): Date {
  const { start } = getJstDayBounds(workDateKey);
  return new Date(start.getTime() + minutes * 60_000);
}

function recalcTotals(
  startedAt: Date | null,
  endedAt: Date | null,
  breakMinutes: number,
  useAutoBreak: boolean,
): {
  totalWorkMinutes: number | null;
  regularMinutes: number | null;
  overtimeMinutes: number | null;
  breakMinutesForDisplay: number;
} {
  if (!startedAt || !endedAt) {
    return {
      totalWorkMinutes: null,
      regularMinutes: null,
      overtimeMinutes: null,
      breakMinutesForDisplay: breakMinutes,
    };
  }

  const gross = diffMinutes(startedAt, endedAt);
  const deduct = useAutoBreak ? AUTO_BREAK_MINUTES : breakMinutes;
  const totalWorkMinutes = Math.max(0, gross - deduct);
  const regularMinutes = Math.min(totalWorkMinutes, REGULAR_MINUTES_PER_DAY);
  const overtimeMinutes = Math.max(0, totalWorkMinutes - REGULAR_MINUTES_PER_DAY);

  return {
    totalWorkMinutes,
    regularMinutes,
    overtimeMinutes,
    breakMinutesForDisplay: deduct,
  };
}

export function applyApprovedCorrections(
  computed: ComputedWorkSession,
  workDateKey: string,
  corrections: ApprovedCorrection[],
): ComputedWorkSession {
  if (corrections.length === 0) return computed;

  let startedAt = computed.startedAt;
  let endedAt = computed.endedAt;
  let breakMinutes = computed.breakMinutesForDisplay;
  let hasBreakOverride = false;

  for (const correction of corrections) {
    switch (correction.field) {
      case "CLOCK_IN":
        startedAt = minutesToJstDate(workDateKey, correction.afterMinutes);
        break;
      case "CLOCK_OUT":
        endedAt = minutesToJstDate(workDateKey, correction.afterMinutes);
        break;
      case "BREAK":
        breakMinutes = correction.afterMinutes;
        hasBreakOverride = true;
        break;
    }
  }

  const totals = recalcTotals(
    startedAt,
    endedAt,
    breakMinutes,
    endedAt ? !hasBreakOverride : false,
  );

  return {
    ...computed,
    startedAt,
    endedAt,
    ...totals,
  };
}

export function previewCorrectionImpact(
  computed: ComputedWorkSession,
  workDateKey: string,
  approved: ApprovedCorrection[],
  pending: ApprovedCorrection,
): { workHoursAfter: string; actualDecimalAfter: number } | null {
  const withPending = applyApprovedCorrections(computed, workDateKey, [
    ...approved,
    pending,
  ]);

  if (withPending.totalWorkMinutes == null) return null;

  const hours = Math.floor(withPending.totalWorkMinutes / 60);
  const minutes = withPending.totalWorkMinutes % 60;

  return {
    workHoursAfter: `${hours}:${minutes.toString().padStart(2, "0")}`,
    actualDecimalAfter: minutesToDecimalHours(withPending.totalWorkMinutes),
  };
}
