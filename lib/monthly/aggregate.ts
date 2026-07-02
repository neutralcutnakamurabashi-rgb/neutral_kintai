import type { ClosingPeriod } from "@/lib/admin/context";
import { eachDateKeyInPeriod } from "@/lib/admin/context";
import { sumPaidLeaveUsageInPeriod } from "@/lib/paid-leave/balance";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { roundMinutesForPayroll } from "@/lib/time/compute-session";
import { REGULAR_MINUTES_PER_DAY } from "@/lib/time/constants";
import { prisma } from "@/lib/prisma";

export type EmployeeMonthlyAggregate = {
  employeeId: string;
  workingDays: number;
  totalMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  paidLeaveDays: number;
};

export type StoreMonthlyAggregate = {
  employeeId: string;
  storeId: string;
  workMinutes: number;
  moveMinutes: number;
};

export async function aggregateEmployeeMonth(
  employeeId: string,
  period: ClosingPeriod,
): Promise<EmployeeMonthlyAggregate> {
  let workingDays = 0;
  let totalMinutes = 0;
  let regularMinutes = 0;
  let overtimeMinutes = 0;

  for (const dateKey of eachDateKeyInPeriod(
    period.startDate,
    period.endDate,
  )) {
    const computed = await buildEffectiveWorkSession(employeeId, dateKey);
    if (!computed?.startedAt) continue;

    workingDays += 1;
    if (computed.totalWorkMinutes != null) {
      const roundedTotal = roundMinutesForPayroll(computed.totalWorkMinutes);
      totalMinutes += roundedTotal;
      regularMinutes += Math.min(roundedTotal, REGULAR_MINUTES_PER_DAY);
      overtimeMinutes += Math.max(0, roundedTotal - REGULAR_MINUTES_PER_DAY);
    }
  }

  const paidLeaveDays = await sumPaidLeaveUsageInPeriod(
    employeeId,
    period.startDate,
    period.endDate,
  );

  return {
    employeeId,
    workingDays,
    totalMinutes,
    regularMinutes,
    overtimeMinutes,
    paidLeaveDays,
  };
}

export async function aggregateStoreSummaries(
  period: ClosingPeriod,
): Promise<StoreMonthlyAggregate[]> {
  const sessions = await prisma.workSession.findMany({
    where: {
      workDate: {
        gte: period.startDate,
        lte: period.endDate,
      },
    },
    include: {
      segments: true,
    },
  });

  const totals = new Map<string, StoreMonthlyAggregate>();

  for (const session of sessions) {
    const segments = [...session.segments].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
    );
    const storeMinutes = new Map<string, { work: number; move: number }>();
    let lastWorkStoreId: string | null = null;

    for (const segment of segments) {
      if (!segment.endedAt) continue;

      const minutes = Math.max(
        0,
        Math.floor(
          (segment.endedAt.getTime() - segment.startedAt.getTime()) / 60_000,
        ),
      );

      if (segment.type === "WORK" && segment.storeId) {
        const current = storeMinutes.get(segment.storeId) ?? {
          work: 0,
          move: 0,
        };
        current.work += minutes;
        storeMinutes.set(segment.storeId, current);
        lastWorkStoreId = segment.storeId;
      }

      if (segment.type === "MOVE" && lastWorkStoreId) {
        const current = storeMinutes.get(lastWorkStoreId) ?? {
          work: 0,
          move: 0,
        };
        current.move += minutes;
        storeMinutes.set(lastWorkStoreId, current);
      }
    }

    for (const [storeId, minutes] of storeMinutes) {
      const key = `${session.employeeId}:${storeId}`;
      const current = totals.get(key) ?? {
        employeeId: session.employeeId,
        storeId,
        workMinutes: 0,
        moveMinutes: 0,
      };
      current.workMinutes += minutes.work;
      current.moveMinutes += minutes.move;
      totals.set(key, current);
    }
  }

  return Array.from(totals.values());
}
