import type { ClosingPeriod } from "@/lib/admin/context";
import { eachDateKeyInPeriod } from "@/lib/admin/context";
import { sumPaidLeaveUsageInPeriod } from "@/lib/paid-leave/balance";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { roundMinutesForPayroll } from "@/lib/time/compute-session";
import { AUTO_BREAK_MINUTES, REGULAR_MINUTES_PER_DAY } from "@/lib/time/constants";
import { diffMinutes } from "@/lib/time/dates";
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
  overtimeMinutes: number;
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

/**
 * 店舗×従業員ごとの稼働・残業・移動時間を集計する。
 * 残業時間は/admin/monthly（aggregateEmployeeMonth）と同じ「日次30分丸め後に8時間で線引き」の
 * 方式で1日単位に算出し、複数店舗をまたいだ日はその日の実労働時間の店舗別割合で按分する
 * （割合で按分するため、店舗別合計はその日の残業・稼働時間の合計と必ず一致する）。
 *
 * WorkSession/WorkSegmentは打刻・修正承認のたびに再同期される正本データなので、
 * ここでは日毎にbuildEffectiveWorkSessionを呼び直さず1回のバルククエリで集計する
 * （日数×従業員数ぶんの直列DB往復を避けるための最適化。多店舗をまたいだ日以外は
 * これまでのPL集計と同じ計算になる）。
 */
export async function aggregateStoreSummaries(
  employeeIds: string[],
  period: { startDate: Date; endDate: Date },
): Promise<StoreMonthlyAggregate[]> {
  const sessions = await prisma.workSession.findMany({
    where: {
      employeeId: { in: employeeIds },
      workDate: {
        gte: period.startDate,
        lte: period.endDate,
      },
    },
    include: { segments: true },
  });

  const totals = new Map<string, StoreMonthlyAggregate>();

  const getOrCreate = (employeeId: string, storeId: string) => {
    const key = `${employeeId}:${storeId}`;
    const existing = totals.get(key);
    if (existing) return existing;
    const created: StoreMonthlyAggregate = {
      employeeId,
      storeId,
      workMinutes: 0,
      overtimeMinutes: 0,
      moveMinutes: 0,
    };
    totals.set(key, created);
    return created;
  };

  for (const session of sessions) {
    const segments = [...session.segments].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
    );

    const storeWorkRaw = new Map<string, number>();
    const storeMoveMinutes = new Map<string, number>();
    let lastWorkStoreId: string | null = null;

    for (const segment of segments) {
      if (!segment.endedAt) continue;
      const minutes = diffMinutes(segment.startedAt, segment.endedAt);

      if (segment.type === "WORK" && segment.storeId) {
        storeWorkRaw.set(
          segment.storeId,
          (storeWorkRaw.get(segment.storeId) ?? 0) + minutes,
        );
        lastWorkStoreId = segment.storeId;
      }

      if (segment.type === "MOVE" && lastWorkStoreId) {
        storeMoveMinutes.set(
          lastWorkStoreId,
          (storeMoveMinutes.get(lastWorkStoreId) ?? 0) + minutes,
        );
      }
    }

    // 退勤済みの日だけ日次の残業判定ができる（未退勤の当日進行中セッションは
    // 稼働・移動時間はそのまま集計し、残業は0とする）
    let dayRegularMinutes = 0;
    let dayOvertimeMinutes = 0;
    if (session.startedAt && session.endedAt) {
      const gross = diffMinutes(session.startedAt, session.endedAt);
      const rawTotal = Math.max(0, gross - AUTO_BREAK_MINUTES);
      const roundedTotal = roundMinutesForPayroll(rawTotal);
      dayRegularMinutes = Math.min(roundedTotal, REGULAR_MINUTES_PER_DAY);
      dayOvertimeMinutes = Math.max(0, roundedTotal - REGULAR_MINUTES_PER_DAY);
    }

    const rawTotalWork = Array.from(storeWorkRaw.values()).reduce(
      (sum, minutes) => sum + minutes,
      0,
    );

    for (const [storeId, rawMinutes] of storeWorkRaw) {
      const current = getOrCreate(session.employeeId, storeId);
      if (session.startedAt && session.endedAt && rawTotalWork > 0) {
        const share = rawMinutes / rawTotalWork;
        const storeOvertime = dayOvertimeMinutes * share;
        current.workMinutes += dayRegularMinutes * share + storeOvertime;
        current.overtimeMinutes += storeOvertime;
      } else {
        // 未退勤（進行中）の日は日次丸め・残業判定ができないため実測分のみ加算
        current.workMinutes += rawMinutes;
      }
    }

    for (const [storeId, minutes] of storeMoveMinutes) {
      getOrCreate(session.employeeId, storeId).moveMinutes += minutes;
    }
  }

  return Array.from(totals.values()).map((item) => ({
    ...item,
    workMinutes: Math.round(item.workMinutes),
    overtimeMinutes: Math.round(item.overtimeMinutes),
  }));
}
