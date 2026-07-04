import type { Prisma } from "@prisma/client";

import { applyApprovedCorrections } from "@/lib/time/apply-corrections";
import { buildSegmentSummary, computeWorkSession } from "@/lib/time/compute-session";
import { REGULAR_MINUTES_PER_DAY } from "@/lib/time/constants";
import { diffMinutes, formatJstDateKey, getJstDayBounds, parseWorkDate } from "@/lib/time/dates";
import { parseMoveToStoreId } from "@/lib/time/parse-entry";
import type { ComputedWorkSession } from "@/lib/time/types";
import { prisma } from "@/lib/prisma";

type TransactionClient = Prisma.TransactionClient;

async function loadStoreShortNames(
  tx: TransactionClient,
): Promise<Map<string, string>> {
  const stores = await tx.store.findMany({
    select: { id: true, shortName: true },
  });
  return new Map(stores.map((store) => [store.id, store.shortName]));
}

async function loadEntriesForWorkDate(
  tx: TransactionClient,
  employeeId: string,
  workDateKey: string,
) {
  const { start, end } = getJstDayBounds(workDateKey);
  return tx.timeEntry.findMany({
    where: {
      employeeId,
      recordedAt: {
        gte: start,
        lt: end,
      },
    },
    orderBy: { recordedAt: "asc" },
  });
}

function mapEntries(
  entries: Awaited<ReturnType<typeof loadEntriesForWorkDate>>,
) {
  return entries.map((entry) => ({
    type: entry.type,
    storeId: entry.storeId,
    recordedAt: entry.recordedAt,
    moveToStoreId: parseMoveToStoreId(entry.deviceLabel),
  }));
}

async function loadApprovedCorrections(
  tx: TransactionClient,
  employeeId: string,
  workDateKey: string,
) {
  const workDate = parseWorkDate(workDateKey);
  return tx.correction.findMany({
    where: { employeeId, workDate, status: "APPROVED" },
    select: { field: true, afterMinutes: true },
    orderBy: { reviewedAt: "asc" },
  });
}

async function persistComputedSession(
  tx: TransactionClient,
  employeeId: string,
  workDateKey: string,
  computed: ComputedWorkSession,
) {
  const workDate = parseWorkDate(workDateKey);

  if (!computed.startedAt) {
    await tx.workSession.deleteMany({
      where: { employeeId, workDate },
    });
    return null;
  }

  const session = await tx.workSession.upsert({
    where: {
      employeeId_workDate: { employeeId, workDate },
    },
    create: {
      employeeId,
      workDate,
      startedAt: computed.startedAt,
      endedAt: computed.endedAt,
    },
    update: {
      startedAt: computed.startedAt,
      endedAt: computed.endedAt,
    },
  });

  await tx.workSegment.deleteMany({ where: { sessionId: session.id } });
  await tx.breakRecord.deleteMany({ where: { sessionId: session.id } });

  if (computed.segments.length > 0) {
    await tx.workSegment.createMany({
      data: computed.segments.map((segment) => ({
        sessionId: session.id,
        storeId: segment.storeId,
        type: segment.type,
        startedAt: segment.startedAt,
        endedAt: segment.endedAt,
      })),
    });
  }

  if (computed.breakRecords.length > 0) {
    await tx.breakRecord.createMany({
      data: computed.breakRecords.map((record) => ({
        sessionId: session.id,
        startedAt: record.startedAt,
        endedAt: record.endedAt,
        durationMinutes: record.durationMinutes,
        isAutoDeducted: record.isAutoDeducted,
      })),
    });
  }

  return session;
}

async function computeRawSession(
  tx: TransactionClient,
  employeeId: string,
  workDateKey: string,
): Promise<ComputedWorkSession | null> {
  const [entries, storeShortNames] = await Promise.all([
    loadEntriesForWorkDate(tx, employeeId, workDateKey),
    loadStoreShortNames(tx),
  ]);

  if (entries.length === 0) return null;

  return computeWorkSession(workDateKey, mapEntries(entries), {
    storeShortNames,
  });
}

export async function buildEffectiveWorkSession(
  employeeId: string,
  workDateKey: string,
): Promise<ComputedWorkSession | null> {
  return prisma.$transaction(async (tx) => {
    const [raw, approved] = await Promise.all([
      computeRawSession(tx, employeeId, workDateKey),
      loadApprovedCorrections(tx, employeeId, workDateKey),
    ]);

    if (!raw?.startedAt) return null;
    return applyApprovedCorrections(raw, workDateKey, approved);
  });
}

export async function syncWorkSessionForEmployeeDate(
  employeeId: string,
  workDateKey: string,
): Promise<ComputedWorkSession | null> {
  return prisma.$transaction(async (tx) => {
    const [raw, approved, storeShortNames] = await Promise.all([
      computeRawSession(tx, employeeId, workDateKey),
      loadApprovedCorrections(tx, employeeId, workDateKey),
      loadStoreShortNames(tx),
    ]);

    if (!raw?.startedAt) {
      await tx.workSession.deleteMany({
        where: {
          employeeId,
          workDate: parseWorkDate(workDateKey),
        },
      });
      return null;
    }

    const computed = applyApprovedCorrections(raw, workDateKey, approved);
    const hasBreakOverride = approved.some((item) => item.field === "BREAK");
    const breakRecords = computed.endedAt
      ? [
          {
            startedAt: null,
            endedAt: null,
            durationMinutes: computed.breakMinutesForDisplay,
            isAutoDeducted: !hasBreakOverride,
          },
        ]
      : raw.breakRecords.filter((record) => !record.isAutoDeducted);

    await persistComputedSession(tx, employeeId, workDateKey, {
      ...computed,
      segments: raw.segments,
      breakRecords,
    });

    return computed;
  });
}

export async function syncWorkSessionAfterPunch(
  employeeId: string,
  recordedAt: Date,
): Promise<ComputedWorkSession | null> {
  const workDateKey = formatJstDateKey(recordedAt);
  return syncWorkSessionForEmployeeDate(employeeId, workDateKey);
}

export async function getComputedWorkSession(
  employeeId: string,
  workDateKey: string,
): Promise<ComputedWorkSession | null> {
  return buildEffectiveWorkSession(employeeId, workDateKey);
}

/**
 * /admin/daily・/admin/monthly など、期間内の全従業員×全日を表示するページ専用。
 * WorkSession/WorkSegment/BreakRecordは打刻・修正承認のたびに再同期される正本データ
 * （lib/monthly/aggregate.tsのaggregateStoreSummariesと同じ前提）なので、
 * 日毎にbuildEffectiveWorkSessionを呼び直さず1回のバルククエリ＋メモリ内計算で再構築する。
 *
 * 唯一の既知の簡略化: 移動中(STORE_MOVE)セグメントは移動元しか永続化されず移動先storeIdを
 * 持たないため、ちょうど移動中の瞬間にページを開いた場合のみactiveStoreId・segmentSummaryの
 * 移動先表示が省略される（給与計算には影響しない）。
 */
export async function buildEffectiveWorkSessionsBulk(
  employeeIds: string[],
  period: { startDate: Date; endDate: Date },
): Promise<Map<string, ComputedWorkSession>> {
  const result = new Map<string, ComputedWorkSession>();
  if (employeeIds.length === 0) return result;

  const [sessions, stores] = await Promise.all([
    prisma.workSession.findMany({
      where: {
        employeeId: { in: employeeIds },
        workDate: { gte: period.startDate, lte: period.endDate },
      },
      include: { segments: true, breakRecords: true },
    }),
    prisma.store.findMany({ select: { id: true, shortName: true } }),
  ]);

  const storeShortNames = new Map(
    stores.map((store) => [store.id, store.shortName]),
  );

  for (const session of sessions) {
    if (!session.startedAt) continue;

    const segments = [...session.segments]
      .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
      .map((segment) => ({
        type: segment.type,
        storeId: segment.storeId,
        startedAt: segment.startedAt,
        endedAt: segment.endedAt,
      }));

    const breakRecords = session.breakRecords.map((record) => ({
      startedAt: record.startedAt,
      endedAt: record.endedAt,
      durationMinutes: record.durationMinutes,
      isAutoDeducted: record.isAutoDeducted,
    }));

    const lastSegment = segments[segments.length - 1] ?? null;
    const openWorkSegment =
      lastSegment && lastSegment.type === "WORK" && !lastSegment.endedAt
        ? lastSegment
        : null;
    const openMoveSegment =
      lastSegment && lastSegment.type === "MOVE" && !lastSegment.endedAt
        ? lastSegment
        : null;
    // 退勤済み日のダミー休憩レコード(startedAt: null)を「休憩中」と誤検知しないよう除外
    const openBreakRecord = session.endedAt
      ? null
      : (breakRecords.find(
          (record) => record.startedAt !== null && record.endedAt === null,
        ) ?? null);

    let status: ComputedWorkSession["status"];
    if (session.endedAt) {
      status = "off";
    } else if (openBreakRecord) {
      status = "on_break";
    } else if (openMoveSegment) {
      status = "moving";
    } else if (openWorkSegment) {
      status = "working";
    } else {
      status = "off";
    }

    const activeStoreId =
      status === "off" || status === "moving"
        ? null
        : ([...segments]
            .reverse()
            .find((segment) => segment.type === "WORK" && segment.storeId)
            ?.storeId ?? null);

    const breakMinutesForDisplay = breakRecords.reduce(
      (sum, record) => sum + record.durationMinutes,
      0,
    );

    let totalWorkMinutes: number | null = null;
    let regularMinutes: number | null = null;
    let overtimeMinutes: number | null = null;
    if (session.startedAt && session.endedAt) {
      const gross = diffMinutes(session.startedAt, session.endedAt);
      totalWorkMinutes = Math.max(0, gross - breakMinutesForDisplay);
      regularMinutes = Math.min(totalWorkMinutes, REGULAR_MINUTES_PER_DAY);
      overtimeMinutes = Math.max(0, totalWorkMinutes - REGULAR_MINUTES_PER_DAY);
    }

    const workDateKey = formatJstDateKey(session.workDate);
    const computed: ComputedWorkSession = {
      workDateKey,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      segments,
      breakRecords,
      status,
      activeStoreId,
      openMoveToStoreId: null,
      totalWorkMinutes,
      regularMinutes,
      overtimeMinutes,
      breakMinutesForDisplay,
      segmentSummary: buildSegmentSummary(segments, null, storeShortNames),
    };

    result.set(`${session.employeeId}:${workDateKey}`, computed);
  }

  return result;
}
