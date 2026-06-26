import { formatJstDateKey, formatJstDateLabel, formatJstTime, parseWorkDate } from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

import type { KioskOpenSession } from "@/lib/kiosk/types";

async function buildKioskOpenSession(
  employeeId: string,
  workDate: Date,
): Promise<KioskOpenSession | null> {
  const workDateKey = formatJstDateKey(workDate);
  const computed = await buildEffectiveWorkSession(employeeId, workDateKey);
  if (!computed?.startedAt || computed.endedAt) return null;

  const pendingClockOut = await prisma.correction.findFirst({
    where: {
      employeeId,
      workDate,
      field: "CLOCK_OUT",
      status: "PENDING",
    },
    select: { id: true },
  });

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { homeStoreId: true },
  });

  const storeId =
    computed.activeStoreId ??
    computed.segments.find((segment) => segment.type === "WORK" && segment.storeId)
      ?.storeId ??
    employee?.homeStoreId ??
    "";

  if (!storeId) return null;

  return {
    workDateKey,
    workDateLabel: formatJstDateLabel(workDateKey),
    clockIn: formatJstTime(computed.startedAt),
    storeId,
    pendingClockOutCorrection: pendingClockOut != null,
  };
}

export async function findKioskOpenSessions(
  employeeId: string,
): Promise<KioskOpenSession[]> {
  const todayDate = parseWorkDate(formatJstDateKey(new Date()));

  const sessions = await prisma.workSession.findMany({
    where: {
      employeeId,
      endedAt: null,
      workDate: { lt: todayDate },
      startedAt: { not: null },
    },
    orderBy: { workDate: "asc" },
    select: {
      workDate: true,
    },
  });

  const rows: KioskOpenSession[] = [];
  for (const session of sessions) {
    const row = await buildKioskOpenSession(employeeId, session.workDate);
    if (row) rows.push(row);
  }
  return rows;
}

/** 最も古い未対応日（申請待ちでない日）を返す。すべて申請中なら最古の日を返す。 */
export async function findKioskOpenSession(
  employeeId: string,
): Promise<KioskOpenSession | null> {
  const sessions = await findKioskOpenSessions(employeeId);
  if (sessions.length === 0) return null;
  return sessions.find((session) => !session.pendingClockOutCorrection) ?? sessions[0];
}
