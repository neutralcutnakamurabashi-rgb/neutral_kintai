import holiday_jp from "@holiday-jp/holiday_jp";

function toLocalDate(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isPublicHoliday(dateKey: string): boolean {
  return holiday_jp.isHoliday(toLocalDate(dateKey));
}

export function getHolidayName(dateKey: string): string | null {
  const date = toLocalDate(dateKey);
  if (!holiday_jp.isHoliday(date)) return null;
  const holidays = holiday_jp.between(date, date);
  return holidays[0]?.name ?? "祝日";
}
