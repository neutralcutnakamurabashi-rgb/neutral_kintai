import type { Prisma } from "@prisma/client";

import { applyApprovedCorrections } from "@/lib/time/apply-corrections";
import { computeWorkSession } from "@/lib/time/compute-session";
import { formatJstDateKey, getJstDayBounds, parseWorkDate } from "@/lib/time/dates";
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
