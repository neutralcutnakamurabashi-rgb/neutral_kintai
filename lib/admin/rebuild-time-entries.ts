import type { TimeEntryType } from "@prisma/client";

import type {
  AttendanceTimelineBlock,
  AttendanceWorkBlock,
} from "@/lib/admin/attendance-types";
import {
  parseTimeOnDate,
  validateTimeValue,
} from "@/lib/admin/attendance-shared";
import { diffMinutes } from "@/lib/time/dates";

export type RebuiltTimeEntry = {
  type: TimeEntryType;
  storeId: string;
  recordedAt: Date;
  deviceLabel: string;
  moveToStoreId?: string;
};

function minutesFromMidnight(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function validateTimelineBlocks(
  workDate: string,
  blocks: AttendanceTimelineBlock[],
): { ok: true } | { ok: false; error: string; status: number } {
  if (blocks.length === 0) {
    return { ok: false, error: "勤務ブロックを1つ以上入力してください", status: 400 };
  }

  if (blocks[0]?.kind !== "work") {
    return { ok: false, error: "最初は勤務ブロックにしてください", status: 400 };
  }

  if (blocks[blocks.length - 1]?.kind !== "work") {
    return { ok: false, error: "最後は勤務ブロックにしてください", status: 400 };
  }

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    const expectedKind = index % 2 === 0 ? "work" : "move";
    if (block.kind !== expectedKind) {
      return {
        ok: false,
        error: "勤務と移動は交互に並べてください",
        status: 400,
      };
    }

    if (block.kind === "work") {
      const startCheck = validateTimeValue(block.start, "開始時刻");
      if (!startCheck.ok) return startCheck;
      const endCheck = validateTimeValue(block.end, "終了時刻");
      if (!endCheck.ok) return endCheck;
      if (minutesFromMidnight(block.end) <= minutesFromMidnight(block.start)) {
        return {
          ok: false,
          error: "勤務の終了は開始より後にしてください",
          status: 400,
        };
      }
      if (!block.storeId) {
        return { ok: false, error: "勤務店舗を選んでください", status: 400 };
      }
      continue;
    }

    const startCheck = validateTimeValue(block.start, "移動開始");
    if (!startCheck.ok) return startCheck;
    const endCheck = validateTimeValue(block.end, "移動終了");
    if (!endCheck.ok) return endCheck;
    if (minutesFromMidnight(block.end) <= minutesFromMidnight(block.start)) {
      return {
        ok: false,
        error: "移動終了は移動開始より後にしてください",
        status: 400,
      };
    }
    if (!block.toStoreId) {
      return { ok: false, error: "移動先店舗を選んでください", status: 400 };
    }
  }

  for (let index = 0; index < blocks.length - 1; index += 1) {
    const current = blocks[index];
    const next = blocks[index + 1];
    if (current.kind === "work" && next.kind === "move") {
      if (current.end !== next.start) {
        return {
          ok: false,
          error: "移動開始は直前の勤務終了と同じ時刻にしてください",
          status: 400,
        };
      }
    }
    if (current.kind === "move" && next.kind === "work") {
      if (current.end !== next.start) {
        return {
          ok: false,
          error: "移動終了は次の勤務開始と同じ時刻にしてください",
          status: 400,
        };
      }
      if (current.toStoreId !== next.storeId) {
        return {
          ok: false,
          error: "移動先店舗と次の勤務店舗を一致させてください",
          status: 400,
        };
      }
    }
  }

  const firstWork = blocks[0] as AttendanceWorkBlock;
  const lastWork = blocks[blocks.length - 1] as AttendanceWorkBlock;
  const totalSpan = diffMinutes(
    parseTimeOnDate(workDate, firstWork.start),
    parseTimeOnDate(workDate, lastWork.end),
  );
  if (totalSpan > 24 * 60) {
    return { ok: false, error: "1日の勤務時間が長すぎます", status: 400 };
  }

  return { ok: true };
}

export function rebuildTimeEntriesFromTimeline(
  workDate: string,
  blocks: AttendanceTimelineBlock[],
  deviceLabel: string,
): RebuiltTimeEntry[] {
  const workBlocks = blocks.filter(
    (block): block is AttendanceWorkBlock => block.kind === "work",
  );
  const entries: RebuiltTimeEntry[] = [];

  const firstWork = workBlocks[0];
  entries.push({
    type: "CLOCK_IN",
    storeId: firstWork.storeId,
    recordedAt: parseTimeOnDate(workDate, firstWork.start),
    deviceLabel,
  });

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.kind === "move") {
      const previousWork = blocks[index - 1] as AttendanceWorkBlock;
      entries.push({
        type: "STORE_MOVE",
        storeId: previousWork.storeId,
        recordedAt: parseTimeOnDate(workDate, block.start),
        deviceLabel: `${deviceLabel}|to:${block.toStoreId}`,
        moveToStoreId: block.toStoreId,
      });
      continue;
    }

    if (block.kind === "work" && index > 0) {
      entries.push({
        type: "CLOCK_IN",
        storeId: block.storeId,
        recordedAt: parseTimeOnDate(workDate, block.start),
        deviceLabel,
      });
    }

    const isLastWork =
      block.kind === "work" &&
      blocks.slice(index + 1).every((item) => item.kind !== "work");
    if (isLastWork && block.kind === "work") {
      entries.push({
        type: "CLOCK_OUT",
        storeId: block.storeId,
        recordedAt: parseTimeOnDate(workDate, block.end),
        deviceLabel,
      });
    }
  }

  return entries;
}
