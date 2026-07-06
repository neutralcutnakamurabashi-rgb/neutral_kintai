import type { SessionUser } from "@/lib/auth/types";
import type {
  AttendanceDayDetail,
  AttendanceTimelineBlock,
} from "@/lib/admin/attendance-types";
import {
  assertActiveEmployee,
  assertOwnerCanEditAttendance,
  buildManualDeviceLabel,
  parseTimeOnDate,
  recordOwnerBreakOverride,
  validateBreakMinutes,
  validateTimeValue,
  validateWorkDateInPeriod,
  workDateToDbDate,
} from "@/lib/admin/attendance-shared";
import {
  rebuildTimeEntriesFromTimeline,
  validateTimelineBlocks,
} from "@/lib/admin/rebuild-time-entries";
import { statusLabel } from "@/lib/attendance/status";
import { formatJstDateLabel, formatJstTime, getJstDayBounds } from "@/lib/time/dates";
import { AUTO_BREAK_MINUTES } from "@/lib/time/constants";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

function segmentsToTimeline(
  segments: Array<{
    type: "WORK" | "MOVE";
    storeId: string | null;
    startedAt: Date;
    endedAt: Date | null;
  }>,
): AttendanceTimelineBlock[] {
  const blocks: AttendanceTimelineBlock[] = [];
  let previousWorkStoreId: string | null = null;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (!segment.endedAt) continue;

    if (segment.type === "WORK" && segment.storeId) {
      blocks.push({
        kind: "work",
        storeId: segment.storeId,
        start: formatJstTime(segment.startedAt),
        end: formatJstTime(segment.endedAt),
      });
      previousWorkStoreId = segment.storeId;
      continue;
    }

    if (segment.type === "MOVE") {
      const nextSegment = segments.slice(index + 1).find((item) => item.endedAt);
      blocks.push({
        kind: "move",
        toStoreId:
          nextSegment?.type === "WORK" && nextSegment.storeId
            ? nextSegment.storeId
            : previousWorkStoreId ?? "",
        start: formatJstTime(segment.startedAt),
        end: formatJstTime(segment.endedAt),
      });
    }
  }

  return blocks.filter(
    (block) => block.kind === "work" || block.toStoreId.length > 0,
  );
}

export async function getAttendanceDayDetail(
  reviewer: SessionUser,
  employeeId: string,
  workDate: string,
): Promise<
  | { ok: true; detail: AttendanceDayDetail }
  | { ok: false; error: string; status: number }
> {
  if (reviewer.role === "EMPLOYEE") {
    return { ok: false, error: "ログインが必要です", status: 401 };
  }

  const employeeCheck = await assertActiveEmployee(employeeId);
  if (!employeeCheck.ok) return employeeCheck;

  const computed = await buildEffectiveWorkSession(employeeId, workDate);
  if (!computed?.startedAt) {
    return { ok: false, error: "この日の勤務データがありません", status: 404 };
  }

  const { start, end } = getJstDayBounds(workDate);
  const hasStoreMove = !!(await prisma.timeEntry.findFirst({
    where: {
      employeeId,
      type: "STORE_MOVE",
      recordedAt: { gte: start, lt: end },
    },
    select: { id: true },
  }));

  const blocks = segmentsToTimeline(
    computed.segments.map((segment) => ({
      type: segment.type,
      storeId: segment.storeId,
      startedAt: segment.startedAt,
      endedAt: segment.endedAt,
    })),
  );

  if (blocks.length === 0 && computed.activeStoreId && computed.startedAt) {
    blocks.push({
      kind: "work",
      storeId: computed.activeStoreId,
      start: formatJstTime(computed.startedAt),
      end: computed.endedAt ? formatJstTime(computed.endedAt) : formatJstTime(computed.startedAt),
    });
  }

  return {
    ok: true,
    detail: {
      workDate,
      workDateLabel: formatJstDateLabel(workDate),
      isActive: !computed.endedAt,
      hasStoreMove,
      status: statusLabel(computed.status),
      activeStoreId: computed.activeStoreId,
      clockIn: formatJstTime(computed.startedAt),
      clockOut: computed.endedAt ? formatJstTime(computed.endedAt) : null,
      breakMinutes: computed.breakMinutesForDisplay,
      blocks,
    },
  };
}

async function replaceDayTimeEntries(
  reviewer: SessionUser,
  employeeId: string,
  workDate: string,
  entries: ReturnType<typeof rebuildTimeEntriesFromTimeline>,
): Promise<void> {
  const { start, end } = getJstDayBounds(workDate);
  const deviceLabel = buildManualDeviceLabel(reviewer.userId);

  await prisma.$transaction(async (tx) => {
    await tx.timeEntry.deleteMany({
      where: {
        employeeId,
        recordedAt: { gte: start, lt: end },
      },
    });

    await tx.correction.deleteMany({
      where: {
        employeeId,
        workDate: workDateToDbDate(workDate),
      },
    });

    if (entries.length > 0) {
      await tx.timeEntry.createMany({
        data: entries.map((entry) => ({
          employeeId,
          storeId: entry.storeId,
          type: entry.type,
          recordedAt: entry.recordedAt,
          deviceLabel: entry.deviceLabel,
        })),
      });
    }
  });
}

export async function patchActiveAttendance(
  reviewer: SessionUser,
  input: {
    employeeId: string;
    workDate: string;
    storeId: string;
    clockIn: string;
  },
): Promise<
  | { ok: true; message: string }
  | { ok: false; error: string; status: number }
> {
  const access = await assertOwnerCanEditAttendance(reviewer);
  if (!access.ok) return access;

  const dateCheck = validateWorkDateInPeriod(
    input.workDate,
    access.period.startDate,
    access.period.endDate,
  );
  if (!dateCheck.ok) return dateCheck;

  const clockInCheck = validateTimeValue(input.clockIn, "出社");
  if (!clockInCheck.ok) return clockInCheck;

  const employeeCheck = await assertActiveEmployee(input.employeeId);
  if (!employeeCheck.ok) return employeeCheck;

  const store = await prisma.store.findUnique({
    where: { id: input.storeId },
    select: { id: true },
  });
  if (!store) {
    return { ok: false, error: "店舗が見つかりません", status: 404 };
  }

  const computed = await buildEffectiveWorkSession(
    input.employeeId,
    input.workDate,
  );
  if (!computed?.startedAt) {
    return { ok: false, error: "この日の出勤打刻がありません", status: 400 };
  }
  if (computed.endedAt) {
    return {
      ok: false,
      error: "退勤済みの日は「修正」または「詳細修正」を使ってください",
      status: 400,
    };
  }
  if (computed.status === "moving") {
    return {
      ok: false,
      error: "移動中は修正できません。移動先で到着打刻後に再度お試しください",
      status: 400,
    };
  }

  const { start, end } = getJstDayBounds(input.workDate);
  const entries = await prisma.timeEntry.findMany({
    where: {
      employeeId: input.employeeId,
      recordedAt: { gte: start, lt: end },
    },
    orderBy: { recordedAt: "asc" },
  });

  const hasStoreMove = entries.some((entry) => entry.type === "STORE_MOVE");
  if (hasStoreMove) {
    return {
      ok: false,
      error: "移動履歴がある日は店舗だけ変更できません。退勤後に詳細修正してください",
      status: 409,
    };
  }

  const clockInEntry = entries.find((entry) => entry.type === "CLOCK_IN");
  if (!clockInEntry) {
    return { ok: false, error: "出勤打刻が見つかりません", status: 400 };
  }

  const nextClockInAt = parseTimeOnDate(input.workDate, input.clockIn);
  const otherEntries = entries.filter((entry) => entry.id !== clockInEntry.id);
  if (otherEntries.some((entry) => entry.recordedAt <= nextClockInAt)) {
    return {
      ok: false,
      error: "出社時刻は他の打刻より前にしてください",
      status: 400,
    };
  }

  const oldStoreId = clockInEntry.storeId;

  await prisma.$transaction(async (tx) => {
    await tx.timeEntry.update({
      where: { id: clockInEntry.id },
      data: {
        storeId: input.storeId,
        recordedAt: nextClockInAt,
      },
    });

    const relatedEntries = entries.filter(
      (entry) => entry.id !== clockInEntry.id && entry.storeId === oldStoreId,
    );
    for (const entry of relatedEntries) {
      await tx.timeEntry.update({
        where: { id: entry.id },
        data: { storeId: input.storeId },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "ATTENDANCE_ACTIVE_PATCH",
        target: `${employeeCheck.employee.fullName} / ${input.workDate}`,
        detail: `${input.clockIn} @ ${input.storeId}`,
      },
    });
  });

  const { syncWorkSessionForEmployeeDate } = await import(
    "@/lib/time/sync-session"
  );
  await syncWorkSessionForEmployeeDate(input.employeeId, input.workDate);

  return {
    ok: true,
    message: `${employeeCheck.employee.fullName} の勤務中データを更新しました`,
  };
}

export async function closeActiveAttendance(
  reviewer: SessionUser,
  input: {
    employeeId: string;
    workDate: string;
    clockOut: string;
  },
): Promise<
  | { ok: true; message: string }
  | { ok: false; error: string; status: number }
> {
  const access = await assertOwnerCanEditAttendance(reviewer);
  if (!access.ok) return access;

  const dateCheck = validateWorkDateInPeriod(
    input.workDate,
    access.period.startDate,
    access.period.endDate,
  );
  if (!dateCheck.ok) return dateCheck;

  const clockOutCheck = validateTimeValue(input.clockOut, "退社");
  if (!clockOutCheck.ok) return clockOutCheck;

  const employeeCheck = await assertActiveEmployee(input.employeeId);
  if (!employeeCheck.ok) return employeeCheck;

  const computed = await buildEffectiveWorkSession(
    input.employeeId,
    input.workDate,
  );
  if (!computed?.startedAt) {
    return { ok: false, error: "この日の出勤打刻がありません", status: 400 };
  }
  if (computed.endedAt) {
    return {
      ok: false,
      error: "退勤済みの日は「修正」または「詳細修正」を使ってください",
      status: 400,
    };
  }
  if (computed.status === "on_break") {
    return {
      ok: false,
      error: "休憩中の記録があります。詳細修正で対応してください",
      status: 400,
    };
  }
  if (computed.status === "moving") {
    return {
      ok: false,
      error: "移動中の記録があります。詳細修正で対応してください",
      status: 400,
    };
  }

  const storeId =
    computed.activeStoreId ??
    computed.segments.find((segment) => segment.type === "WORK" && segment.storeId)
      ?.storeId;
  if (!storeId) {
    return { ok: false, error: "退勤する店舗を特定できません", status: 400 };
  }

  const clockOutAt = parseTimeOnDate(input.workDate, input.clockOut);
  const { start, end } = getJstDayBounds(input.workDate);
  const entries = await prisma.timeEntry.findMany({
    where: {
      employeeId: input.employeeId,
      recordedAt: { gte: start, lt: end },
    },
    orderBy: { recordedAt: "asc" },
  });

  const lastEntry = entries.at(-1);
  if (!lastEntry || clockOutAt <= lastEntry.recordedAt) {
    return {
      ok: false,
      error: "退社時刻は最後の打刻より後にしてください",
      status: 400,
    };
  }

  const deviceLabel = buildManualDeviceLabel(reviewer.userId);

  await prisma.$transaction(async (tx) => {
    await tx.timeEntry.create({
      data: {
        employeeId: input.employeeId,
        storeId,
        type: "CLOCK_OUT",
        recordedAt: clockOutAt,
        deviceLabel,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "ATTENDANCE_ACTIVE_CLOSE",
        target: `${employeeCheck.employee.fullName} / ${input.workDate}`,
        detail: input.clockOut,
      },
    });
  });

  const { syncWorkSessionForEmployeeDate } = await import(
    "@/lib/time/sync-session"
  );
  const synced = await syncWorkSessionForEmployeeDate(
    input.employeeId,
    input.workDate,
  );

  if (!synced?.endedAt) {
    return {
      ok: false,
      error: "退社の反映に失敗しました。入力内容を確認してください",
      status: 500,
    };
  }

  return {
    ok: true,
    message: `${employeeCheck.employee.fullName} の ${input.workDate} に退社 ${input.clockOut} を登録しました`,
  };
}

export async function saveSegmentAttendance(
  reviewer: SessionUser,
  input: {
    employeeId: string;
    workDate: string;
    blocks: AttendanceTimelineBlock[];
    breakMinutes?: number;
  },
): Promise<
  | { ok: true; message: string }
  | { ok: false; error: string; status: number }
> {
  const access = await assertOwnerCanEditAttendance(reviewer);
  if (!access.ok) return access;

  const dateCheck = validateWorkDateInPeriod(
    input.workDate,
    access.period.startDate,
    access.period.endDate,
  );
  if (!dateCheck.ok) return dateCheck;

  const employeeCheck = await assertActiveEmployee(input.employeeId);
  if (!employeeCheck.ok) return employeeCheck;

  const timelineCheck = validateTimelineBlocks(input.workDate, input.blocks);
  if (!timelineCheck.ok) return timelineCheck;

  const breakMinutes = input.breakMinutes ?? AUTO_BREAK_MINUTES;
  const breakCheck = validateBreakMinutes(breakMinutes);
  if (!breakCheck.ok) return breakCheck;

  const computed = await buildEffectiveWorkSession(
    input.employeeId,
    input.workDate,
  );
  if (!computed?.startedAt) {
    return { ok: false, error: "この日の勤務データがありません", status: 404 };
  }
  if (!computed.endedAt) {
    return {
      ok: false,
      error: "退勤前は詳細修正できません。店舗・出社の修正を使ってください",
      status: 400,
    };
  }

  const deviceLabel = buildManualDeviceLabel(reviewer.userId);
  const rebuilt = rebuildTimeEntriesFromTimeline(
    input.workDate,
    input.blocks,
    deviceLabel,
  );

  await replaceDayTimeEntries(
    reviewer,
    input.employeeId,
    input.workDate,
    rebuilt,
  );

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "ATTENDANCE_SEGMENT",
      target: `${employeeCheck.employee.fullName} / ${input.workDate}`,
      detail: `${input.blocks.length}ブロック`,
    },
  });

  const contextStoreId =
    input.blocks.find((block) => block.kind === "work")?.storeId ??
    computed.activeStoreId ??
    undefined;
  if (contextStoreId) {
    await recordOwnerBreakOverride(
      reviewer,
      input.employeeId,
      contextStoreId,
      input.workDate,
      breakMinutes,
    );
  }

  const { syncWorkSessionForEmployeeDate } = await import(
    "@/lib/time/sync-session"
  );
  const synced = await syncWorkSessionForEmployeeDate(
    input.employeeId,
    input.workDate,
  );

  if (!synced?.endedAt || synced.totalWorkMinutes == null) {
    return {
      ok: false,
      error: "修正後の勤怠集計に失敗しました。入力内容を確認してください",
      status: 500,
    };
  }

  return {
    ok: true,
    message: `${employeeCheck.employee.fullName} の ${input.workDate} を詳細修正しました`,
  };
}
