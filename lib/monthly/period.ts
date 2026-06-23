import { formatJstDateKey } from "@/lib/time/dates";

export function buildPeriodLabel(startDate: Date, endDate: Date): string {
  const startMonth = Number(
    startDate.toLocaleDateString("ja-JP", {
      timeZone: "Asia/Tokyo",
      month: "numeric",
    }),
  );
  const endMonth = Number(
    endDate.toLocaleDateString("ja-JP", {
      timeZone: "Asia/Tokyo",
      month: "numeric",
    }),
  );
  const year = startDate.toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
  });
  return `${year}年${startMonth}-${endMonth}月`;
}

export function nextClosingPeriod(currentEndDate: Date): {
  startDate: Date;
  endDate: Date;
  label: string;
} {
  const startDate = new Date(currentEndDate);
  startDate.setDate(startDate.getDate() + 1);

  const endDate = new Date(startDate);
  endDate.setMonth(endDate.getMonth() + 1);
  endDate.setDate(20);

  return {
    startDate,
    endDate,
    label: buildPeriodLabel(startDate, endDate),
  };
}

export function formatPeriodRange(startDate: Date, endDate: Date): string {
  return `${formatJstDateKey(startDate)} 〜 ${formatJstDateKey(endDate)}`;
}
