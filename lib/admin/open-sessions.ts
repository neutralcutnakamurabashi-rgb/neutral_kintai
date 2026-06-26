import type { Prisma } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import {
  employeeWhereForSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import type { UnclosedSessionRow } from "@/lib/admin/types";
import { formatJstDateKey, formatJstDateLabel, formatJstTime, parseWorkDate } from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

async function loadUnclosedSessions(
  employeeWhere: Prisma.EmployeeWhereInput,
): Promise<UnclosedSessionRow[]> {
  const period = await getClosingPeriod();
  if (!period.id) return [];

  const todayKey = formatJstDateKey(new Date());
  const todayDate = parseWorkDate(todayKey);
  const periodStart = parseWorkDate(formatJstDateKey(period.startDate));
  const periodEnd = parseWorkDate(formatJstDateKey(period.endDate));

  const sessions = await prisma.workSession.findMany({
    where: {
      endedAt: null,
      startedAt: { not: null },
      workDate: {
        gte: periodStart,
        lte: periodEnd,
        lt: todayDate,
      },
      employee: employeeWhere,
    },
    include: {
      employee: { select: { fullName: true } },
    },
    orderBy: [{ workDate: "desc" }, { employee: { fullName: "asc" } }],
  });

  const storeNames = new Map(
    (
      await prisma.store.findMany({
        select: { id: true, name: true },
      })
    ).map((store) => [store.id, store.name]),
  );

  const rows: UnclosedSessionRow[] = [];

  for (const item of sessions) {
    const workDateKey = formatJstDateKey(item.workDate);
    const computed = await buildEffectiveWorkSession(item.employeeId, workDateKey);
    if (!computed?.startedAt || computed.endedAt) continue;

    const storeId =
      computed.activeStoreId ??
      computed.segments.find((segment) => segment.type === "WORK" && segment.storeId)
        ?.storeId ??
      null;

    rows.push({
      employeeId: item.employeeId,
      employeeName: item.employee.fullName,
      workDateKey,
      workDateLabel: formatJstDateLabel(workDateKey),
      clockIn: formatJstTime(computed.startedAt),
      storeName: storeId ? (storeNames.get(storeId) ?? "—") : "—",
    });
  }

  return rows;
}

export async function getUnclosedSessions(
  session: SessionUser,
): Promise<UnclosedSessionRow[]> {
  return loadUnclosedSessions(employeeWhereForSession(session));
}

export async function getGlobalUnclosedSessionCount(): Promise<number> {
  const rows = await loadUnclosedSessions({ isActive: true });
  return rows.length;
}

export async function getUnclosedSessionCount(
  session: SessionUser,
): Promise<number> {
  const rows = await getUnclosedSessions(session);
  return rows.length;
}
