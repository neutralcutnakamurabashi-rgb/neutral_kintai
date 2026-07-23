import {
  AUTO_BREAK_MINUTES,
  PAYROLL_ROUND_MINUTES,
  REGULAR_MINUTES_PER_DAY,
} from "@/lib/time/constants";
import { diffMinutes, formatJstTime } from "@/lib/time/dates";
import type {
  ComputedWorkSession,
  SessionBreakDraft,
  SessionSegmentDraft,
  TimeEntryInput,
} from "@/lib/time/types";

type ProcessorState = {
  startedAt: Date | null;
  endedAt: Date | null;
  segments: SessionSegmentDraft[];
  breakRecords: SessionBreakDraft[];
  openWork: { storeId: string; startedAt: Date } | null;
  openMove: { startedAt: Date; toStoreId: string } | null;
  openBreak: { startedAt: Date } | null;
  inShift: boolean;
  activeStoreId: string | null;
};

function closeOpenWork(state: ProcessorState, at: Date) {
  if (!state.openWork) return;
  state.segments.push({
    type: "WORK",
    storeId: state.openWork.storeId,
    startedAt: state.openWork.startedAt,
    endedAt: at,
  });
  state.openWork = null;
}

function closeOpenMove(state: ProcessorState, at: Date) {
  if (!state.openMove) return;
  state.segments.push({
    type: "MOVE",
    storeId: null,
    startedAt: state.openMove.startedAt,
    endedAt: at,
  });
  state.openMove = null;
}

function closeOpenBreak(state: ProcessorState, at: Date) {
  if (!state.openBreak) return;
  state.breakRecords.push({
    startedAt: state.openBreak.startedAt,
    endedAt: at,
    durationMinutes: diffMinutes(state.openBreak.startedAt, at),
    isAutoDeducted: false,
  });
  state.openBreak = null;
}

function closeOpenSegments(state: ProcessorState, at: Date) {
  closeOpenWork(state, at);
  closeOpenMove(state, at);
  closeOpenBreak(state, at);
}

function maybeCloseMoveOnArrival(state: ProcessorState, entry: TimeEntryInput) {
  if (!state.openMove) return;
  if (entry.type === "STORE_MOVE") return;
  if (entry.storeId !== state.openMove.toStoreId) return;
  closeOpenMove(state, entry.recordedAt);
}

function processEntry(state: ProcessorState, entry: TimeEntryInput) {
  const at = entry.recordedAt;

  maybeCloseMoveOnArrival(state, entry);

  switch (entry.type) {
    case "CLOCK_IN": {
      if (!state.inShift) {
        state.startedAt = at;
        state.inShift = true;
      }
      closeOpenBreak(state, at);
      closeOpenWork(state, at);
      state.openWork = { storeId: entry.storeId, startedAt: at };
      state.activeStoreId = entry.storeId;
      break;
    }
    case "CLOCK_OUT": {
      closeOpenSegments(state, at);
      state.endedAt = at;
      state.inShift = false;
      state.activeStoreId = null;
      break;
    }
    case "BREAK_START": {
      closeOpenWork(state, at);
      closeOpenMove(state, at);
      if (!state.openBreak) {
        state.openBreak = { startedAt: at };
      }
      break;
    }
    case "BREAK_END": {
      closeOpenBreak(state, at);
      if (state.inShift && state.activeStoreId && !state.openWork) {
        state.openWork = {
          storeId: state.activeStoreId,
          startedAt: at,
        };
      }
      break;
    }
    case "STORE_MOVE": {
      const destination = entry.moveToStoreId;
      if (!destination) break;

      closeOpenWork(state, at);
      closeOpenBreak(state, at);
      state.openMove = { startedAt: at, toStoreId: destination };
      state.activeStoreId = destination;
      break;
    }
  }
}

function finalizeOpenSegments(
  state: ProcessorState,
  now: Date,
): SessionSegmentDraft[] {
  const segments = [...state.segments];

  if (state.openWork) {
    segments.push({
      type: "WORK",
      storeId: state.openWork.storeId,
      startedAt: state.openWork.startedAt,
      endedAt: null,
    });
  }

  if (state.openMove) {
    segments.push({
      type: "MOVE",
      storeId: null,
      startedAt: state.openMove.startedAt,
      endedAt: null,
    });
  }

  return segments;
}

function finalizeBreakRecords(
  state: ProcessorState,
  endedAt: Date | null,
  now: Date,
): SessionBreakDraft[] {
  const breaks = [...state.breakRecords];

  if (state.openBreak) {
    const end = endedAt ?? now;
    breaks.push({
      startedAt: state.openBreak.startedAt,
      endedAt: endedAt ? end : null,
      durationMinutes: diffMinutes(state.openBreak.startedAt, end),
      isAutoDeducted: false,
    });
  }

  if (endedAt) {
    breaks.push({
      startedAt: null,
      endedAt: null,
      durationMinutes: AUTO_BREAK_MINUTES,
      isAutoDeducted: true,
    });
  }

  return breaks;
}

function deriveStatus(
  state: ProcessorState,
  endedAt: Date | null,
): ComputedWorkSession["status"] {
  if (!state.startedAt) return "off";
  if (endedAt) return "off";
  if (state.openBreak) return "on_break";
  if (state.openMove) return "moving";
  if (state.inShift) return "working";
  return "off";
}

function sumManualBreakMinutes(breaks: SessionBreakDraft[]): number {
  return breaks
    .filter((record) => !record.isAutoDeducted)
    .reduce((sum, record) => sum + record.durationMinutes, 0);
}

function calcWorkMinutes(
  startedAt: Date | null,
  endedAt: Date | null,
): { total: number | null; regular: number | null; overtime: number | null } {
  if (!startedAt || !endedAt) {
    return { total: null, regular: null, overtime: null };
  }

  const gross = diffMinutes(startedAt, endedAt);
  const rawTotal = Math.max(0, gross - AUTO_BREAK_MINUTES);

  return splitWorkMinutes(rawTotal);
}

export function buildSegmentSummary(
  segments: SessionSegmentDraft[],
  openMoveToStoreId: string | null,
  storeShortNames: Map<string, string>,
): string {
  const parts: string[] = [];

  for (const segment of segments) {
    if (segment.type !== "WORK" || !segment.storeId) continue;

    const shortName =
      storeShortNames.get(segment.storeId) ?? segment.storeId;
    const start = formatJstTime(segment.startedAt);
    const end = segment.endedAt ? formatJstTime(segment.endedAt) : null;
    parts.push(end ? `${shortName} ${start}–${end}` : `${shortName} ${start}–`);
  }

  if (openMoveToStoreId) {
    const destination =
      storeShortNames.get(openMoveToStoreId) ?? openMoveToStoreId;
    parts.push(`→ 移動中${destination ? ` ${destination}` : ""}`);
  }

  return parts.join(" ") || "—";
}

export function computeWorkSession(
  workDateKey: string,
  entries: TimeEntryInput[],
  options?: {
    now?: Date;
    storeShortNames?: Map<string, string>;
  },
): ComputedWorkSession {
  const now = options?.now ?? new Date();
  const storeShortNames = options?.storeShortNames ?? new Map<string, string>();

  const state: ProcessorState = {
    startedAt: null,
    endedAt: null,
    segments: [],
    breakRecords: [],
    openWork: null,
    openMove: null,
    openBreak: null,
    inShift: false,
    activeStoreId: null,
  };

  const sortedEntries = [...entries].sort(
    (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
  );

  for (const entry of sortedEntries) {
    processEntry(state, entry);
  }

  const segments = finalizeOpenSegments(state, now);
  const breakRecords = finalizeBreakRecords(state, state.endedAt, now);
  const { total, regular, overtime } = calcWorkMinutes(
    state.startedAt,
    state.endedAt,
  );

  const breakMinutesForDisplay = state.endedAt
    ? AUTO_BREAK_MINUTES
    : sumManualBreakMinutes(breakRecords);

  return {
    workDateKey,
    startedAt: state.startedAt,
    endedAt: state.endedAt,
    segments,
    breakRecords,
    status: deriveStatus(state, state.endedAt),
    activeStoreId: state.activeStoreId,
    openMoveToStoreId: state.openMove?.toStoreId ?? null,
    totalWorkMinutes: total,
    regularMinutes: regular,
    overtimeMinutes: overtime,
    breakMinutesForDisplay,
    segmentSummary: buildSegmentSummary(
      segments,
      state.openMove?.toStoreId ?? null,
      storeShortNames,
    ),
  };
}

export function minutesToHourDisplay(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${minutes.toString().padStart(2, "0")}`;
}

export function roundMinutesForPayroll(totalMinutes: number): number {
  return (
    Math.floor(totalMinutes / PAYROLL_ROUND_MINUTES) * PAYROLL_ROUND_MINUTES
  );
}

/**
 * 実働時間の丸め（30分単位切り捨て）を先に適用してから時間内・時間外に按分する。
 * 日次・月次・PL出力・GAS給与連携すべてで同じ丸め後の値を使うための共通ロジック。
 */
export function splitWorkMinutes(rawTotalMinutes: number): {
  total: number;
  regular: number;
  overtime: number;
} {
  const total = roundMinutesForPayroll(rawTotalMinutes);
  const regular = Math.min(total, REGULAR_MINUTES_PER_DAY);
  const overtime = Math.max(0, total - REGULAR_MINUTES_PER_DAY);
  return { total, regular, overtime };
}

export function minutesToDecimalHours(totalMinutes: number): number {
  return roundMinutesForPayroll(totalMinutes) / 60;
}
