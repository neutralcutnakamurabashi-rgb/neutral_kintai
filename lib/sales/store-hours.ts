import { getHolidayName, isPublicHoliday } from "@/lib/sales/japanese-holidays";
import { weekdayIndex } from "@/lib/time/dates";

export type StoreClosedRule = {
  isClosed: boolean;
  holidayName: string | null;
};

export type StoreMonthForecast = {
  elapsedBusinessDays: number;
  monthBusinessDays: number;
  remainingBusinessDays: number;
  averageAmount: number | null;
  projectedAmount: number | null;
  ruleLabel: string;
};

export function storeClosedRuleLabel(storeId: string): string {
  switch (storeId) {
    case "sakuradai":
      return "日曜・祝日";
    case "nakamurabashi":
      return "火曜・第1/第3水曜（祝日と重なる日は営業）";
    case "fujimidai":
      return "定休日なし";
    default:
      return "定休日なし";
  }
}

/** 店舗の基本定休日。毎月の手動調整はまだ入れていない */
export function getStoreClosedRule(
  storeId: string,
  dateKey: string,
): StoreClosedRule {
  const weekday = weekdayIndex(dateKey);
  const holidayName = getHolidayName(dateKey);
  const publicHoliday = isPublicHoliday(dateKey);

  if (storeId === "sakuradai") {
    return {
      isClosed: weekday === 0 || publicHoliday,
      holidayName,
    };
  }

  if (storeId === "nakamurabashi") {
    if (publicHoliday) {
      return { isClosed: false, holidayName };
    }
    if (weekday === 2) {
      return { isClosed: true, holidayName: null };
    }
    if (weekday === 3) {
      const day = Number(dateKey.slice(8, 10));
      const weekNum = Math.ceil(day / 7);
      return {
        isClosed: weekNum === 1 || weekNum === 3,
        holidayName: null,
      };
    }
  }

  return { isClosed: false, holidayName };
}

export function countsAsBusinessDay(isClosed: boolean, amount: number): boolean {
  return !isClosed || amount > 0;
}

export function buildStoreMonthForecast(
  storeId: string,
  rows: { dateKey: string; amount: number; isClosed: boolean }[],
  todayKey: string,
): StoreMonthForecast {
  const elapsedRows = rows.filter((row) => row.dateKey <= todayKey);
  const elapsedBusinessDays = elapsedRows.filter((row) =>
    countsAsBusinessDay(row.isClosed, row.amount),
  ).length;
  const monthBusinessDays = rows.filter((row) =>
    countsAsBusinessDay(row.isClosed, row.amount),
  ).length;
  const elapsedAmount = elapsedRows.reduce((sum, row) => sum + row.amount, 0);

  const averageAmount =
    elapsedBusinessDays > 0
      ? Math.round(elapsedAmount / elapsedBusinessDays)
      : null;
  const projectedAmount =
    averageAmount != null ? averageAmount * monthBusinessDays : null;

  return {
    elapsedBusinessDays,
    monthBusinessDays,
    remainingBusinessDays: Math.max(0, monthBusinessDays - elapsedBusinessDays),
    averageAmount,
    projectedAmount,
    ruleLabel: storeClosedRuleLabel(storeId),
  };
}
