import type { AttendanceStatus } from "@/lib/attendance/status";
import type { KioskPunchType } from "@/lib/kiosk/types";
import { computeWorkSession } from "@/lib/time/compute-session";
import type { TimeEntryInput } from "@/lib/time/types";

export type PunchValidationContext = {
  status: AttendanceStatus;
  startedAt: Date | null;
  endedAt: Date | null;
  openMoveToStoreId: string | null;
};

/** 休憩開始のあとに休憩終了がある組の数。2回目の確認に使う。 */
export function countCompletedBreaks(
  entries: Array<{ type: string }>,
): number {
  let open = false;
  let completed = 0;

  for (const entry of entries) {
    if (entry.type === "BREAK_START") {
      open = true;
      continue;
    }
    if (entry.type === "BREAK_END" && open) {
      completed += 1;
      open = false;
    }
  }

  return completed;
}

export function buildPunchContext(
  entries: TimeEntryInput[],
): PunchValidationContext {
  const computed = computeWorkSession("", entries);
  return {
    status: computed.status,
    startedAt: computed.startedAt,
    endedAt: computed.endedAt,
    openMoveToStoreId: computed.openMoveToStoreId,
  };
}

export function validatePunch(
  context: PunchValidationContext,
  type: KioskPunchType,
  options: { storeId: string; moveToStoreId?: string },
): { ok: true } | { ok: false; error: string } {
  const { storeId, moveToStoreId } = options;

  switch (type) {
    case "CLOCK_IN": {
      if (context.endedAt) {
        return { ok: false, error: "すでに退勤済みです" };
      }
      if (context.status === "on_break") {
        return {
          ok: false,
          error: "休憩終了を押してから操作してください",
        };
      }
      if (context.status === "moving") {
        if (context.openMoveToStoreId === storeId) {
          return { ok: true };
        }
        return {
          ok: false,
          error: "移動先店舗のタブレットで出勤してください",
        };
      }
      if (context.startedAt) {
        return { ok: false, error: "すでに出勤済みです" };
      }
      return { ok: true };
    }
    case "CLOCK_OUT": {
      if (!context.startedAt) {
        return { ok: false, error: "出勤打刻がありません" };
      }
      if (context.endedAt) {
        return { ok: false, error: "すでに退勤済みです" };
      }
      if (context.status === "on_break") {
        return {
          ok: false,
          error: "休憩終了を押してから退勤してください",
        };
      }
      if (context.status === "moving") {
        return {
          ok: false,
          error: "移動先店舗に到着してから退勤してください",
        };
      }
      if (context.status !== "working") {
        return { ok: false, error: "退勤できません" };
      }
      return { ok: true };
    }
    case "BREAK_START": {
      if (context.status === "on_break") {
        return { ok: false, error: "すでに休憩中です" };
      }
      if (context.status === "moving") {
        return { ok: false, error: "移動中は休憩を開始できません" };
      }
      if (context.status !== "working") {
        return { ok: false, error: "出勤してから休憩を開始してください" };
      }
      return { ok: true };
    }
    case "BREAK_END": {
      if (context.status !== "on_break") {
        return { ok: false, error: "休憩開始を押していません" };
      }
      return { ok: true };
    }
    case "STORE_MOVE": {
      if (!moveToStoreId) {
        return { ok: false, error: "移動先店舗を指定してください" };
      }
      if (moveToStoreId === storeId) {
        return { ok: false, error: "同じ店舗へは移動できません" };
      }
      if (context.status === "moving") {
        return { ok: false, error: "すでに移動中です" };
      }
      if (context.status === "on_break") {
        return {
          ok: false,
          error: "休憩終了を押してから店舗移動してください",
        };
      }
      if (context.status !== "working") {
        return { ok: false, error: "出勤してから店舗移動してください" };
      }
      return { ok: true };
    }
  }
}

const ALL_PUNCH_TYPES: KioskPunchType[] = [
  "CLOCK_IN",
  "CLOCK_OUT",
  "BREAK_START",
  "BREAK_END",
  "STORE_MOVE",
];

export function getAllowedPunchTypes(
  context: PunchValidationContext,
  options: { storeId: string },
): KioskPunchType[] {
  const allowed: KioskPunchType[] = [];

  for (const type of ALL_PUNCH_TYPES) {
    if (type === "STORE_MOVE") {
      if (context.status === "working") {
        allowed.push(type);
      }
      continue;
    }

    if (validatePunch(context, type, { storeId: options.storeId }).ok) {
      allowed.push(type);
    }
  }

  return allowed;
}
