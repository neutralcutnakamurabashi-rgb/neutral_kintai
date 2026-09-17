import { correctionFieldOptions } from "@/lib/corrections";
import { AUTO_BREAK_MINUTES } from "@/lib/time/constants";
import { diffMinutes, formatJstDateKey, formatJstDateLabel, getJstDayBounds } from "@/lib/time/dates";
import type { ComputedWorkSession } from "@/lib/time/types";
import type { CorrectionContext } from "@/lib/corrections/types";

export function dateToJstMinutes(date: Date, workDateKey: string): number {
  const { start } = getJstDayBounds(workDateKey);
  return diffMinutes(start, date);
}

export function getCorrectionContextFromSession(
  computed: ComputedWorkSession,
  workDateKey: string,
  storeId: string,
  options?: {
    now?: Date;
    approvedBreakMinutes?: number;
  },
): CorrectionContext {
  const now = options?.now ?? new Date();
  const clockInDefault =
    correctionFieldOptions.find((field) => field.id === "clock_in")
      ?.defaultMinutes ?? 9 * 60;
  const clockOutDefault =
    correctionFieldOptions.find((field) => field.id === "clock_out")
      ?.defaultMinutes ?? 17 * 60;

  const todayKey = formatJstDateKey(now);
  const clockedOut = Boolean(computed.endedAt);
  const breakMinutes =
    options?.approvedBreakMinutes !== undefined
      ? options.approvedBreakMinutes
      : clockedOut
        ? computed.breakMinutesForDisplay
        : AUTO_BREAK_MINUTES;

  return {
    workDateKey,
    workDateLabel: formatJstDateLabel(workDateKey),
    storeId,
    clockInMinutes: computed.startedAt
      ? dateToJstMinutes(computed.startedAt, workDateKey)
      : clockInDefault,
    clockOutMinutes: computed.endedAt
      ? dateToJstMinutes(computed.endedAt, workDateKey)
      : workDateKey < todayKey
        ? clockOutDefault
        : dateToJstMinutes(now, workDateKey),
    breakMinutes,
    clockedOut,
  };
}

export function getContextMinutesForField(
  context: CorrectionContext,
  field: "clock_in" | "clock_out" | "break",
): number {
  switch (field) {
    case "clock_in":
      return context.clockInMinutes;
    case "clock_out":
      return context.clockOutMinutes;
    case "break":
      return context.breakMinutes;
  }
}
