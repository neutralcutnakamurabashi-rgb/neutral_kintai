import { formatJstDateKey, parseWorkDate } from "@/lib/time/dates";

function getJstYearMonth(date: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);

  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
  };
}

export function buildPeriodLabel(startDate: Date, endDate: Date): string {
  const start = getJstYearMonth(startDate);
  const end = getJstYearMonth(endDate);
  return `${start.year}年${start.month}-${end.month}月`;
}

export function nextClosingPeriod(currentEndDate: Date): {
  startDate: Date;
  endDate: Date;
  label: string;
} {
  const endKey = formatJstDateKey(currentEndDate);
  const [year, month, day] = endKey.split("-").map(Number);

  const startDate = parseWorkDate(
    formatJstDateKey(new Date(Date.UTC(year, month - 1, day + 1))),
  );

  const { year: startYear, month: startMonth } = getJstYearMonth(startDate);
  let endMonth = startMonth + 1;
  let endYear = startYear;
  if (endMonth > 12) {
    endMonth = 1;
    endYear += 1;
  }

  const endDate = parseWorkDate(
    `${endYear}-${String(endMonth).padStart(2, "0")}-20`,
  );

  return {
    startDate,
    endDate,
    label: buildPeriodLabel(startDate, endDate),
  };
}

export function formatPeriodRange(startDate: Date, endDate: Date): string {
  return `${formatJstDateKey(startDate)} 〜 ${formatJstDateKey(endDate)}`;
}
