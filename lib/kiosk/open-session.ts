import { formatJstDateKey, formatJstDateLabel, formatJstTime, parseWorkDate } from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

import type { KioskOpenSession } from "@/lib/kiosk/types";

export async function findKioskOpenSession(
  employeeId: string,
): Promise<KioskOpenSession | null> {
  const todayDate = parseWorkDate(formatJstDateKey(new Date()));

  const session = await prisma.workSession.findFirst({
    where: {
      employeeId,
      endedAt: null,
      workDate: { lt: todayDate },
      startedAt: { not: null },
    },
    orderBy: { workDate: "desc" },
    select: {
      workDate: true,
    },
  });

  if (!session) return null;

  const workDateKey = formatJstDateKey(session.workDate);
  const computed = await buildEffectiveWorkSession(employeeId, workDateKey);
  if (!computed?.startedAt || computed.endedAt) return null;

  const pendingClockOut = await prisma.correction.findFirst({
    where: {
      employeeId,
      workDate: session.workDate,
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
