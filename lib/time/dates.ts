const JST_TIMEZONE = "Asia/Tokyo";
const jstHourFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: JST_TIMEZONE,
  hour: "2-digit",
  hourCycle: "h23",
});

export function formatJstDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: JST_TIMEZONE }).format(
    date,
  );
}

export function parseWorkDate(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

export function getJstDayBounds(dateKey: string): { start: Date; end: Date } {
  const [year, month, day] = dateKey.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day, -9, 0, 0));
  const end = new Date(Date.UTC(year, month - 1, day + 1, -9, 0, 0));
  return { start, end };
}

export function formatJstTime(date: Date): string {
  return date.toLocaleTimeString("ja-JP", {
    timeZone: JST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatJstHour(date: Date): string {
  return jstHourFormatter.format(date).slice(0, 2);
}

export function formatJstDateLabel(dateKey: string): string {
  const date = parseWorkDate(dateKey);
  return date.toLocaleDateString("ja-JP", {
    timeZone: JST_TIMEZONE,
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}

export function formatJstDateShort(dateKey: string): string {
  const date = parseWorkDate(dateKey);
  return date.toLocaleDateString("ja-JP", {
    timeZone: JST_TIMEZONE,
    month: "numeric",
    day: "numeric",
  });
}

export function shiftWorkDateKey(dateKey: string, deltaDays: number): string {
  const date = parseWorkDate(dateKey);
  return formatJstDateKey(
    new Date(date.getTime() + deltaDays * 86_400_000),
  );
}

/** キオスクの有給取得登録: 過去30日〜未来90日 */
export function isWithinKioskPaidLeaveWindow(
  leaveDateKey: string,
  todayKey = formatJstDateKey(new Date()),
): boolean {
  const minKey = shiftWorkDateKey(todayKey, -30);
  const maxKey = shiftWorkDateKey(todayKey, 90);
  return leaveDateKey >= minKey && leaveDateKey <= maxKey;
}

/** キオスクの修正申請で対象にできるのは本日と前日のみ */
export function isWithinKioskCorrectionWindow(
  workDateKey: string,
  todayKey = formatJstDateKey(new Date()),
): boolean {
  if (workDateKey > todayKey) return false;
  return (
    workDateKey === todayKey ||
    workDateKey === shiftWorkDateKey(todayKey, -1)
  );
}

export function diffMinutes(start: Date, end: Date): number {
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 60000));
}

/** JST の日付キーと HH:mm から UTC Date を生成 */
export function parseJstDateTime(dateKey: string, time: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 9, minute, 0));
}

const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

export function formatYearMonth(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function isYearMonth(value: string): boolean {
  return YEAR_MONTH_RE.test(value);
}

/** 未指定・不正な値、または当月より先は当月に揃える */
export function resolveYearMonth(
  value: string | undefined,
  currentYearMonth: string,
): string {
  if (!value || !isYearMonth(value) || value > currentYearMonth) {
    return currentYearMonth;
  }
  return value;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [year, month] = yearMonth.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatYearMonthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return `${year}年${month}月`;
}

export function yearMonthDateKeys(yearMonth: string): string[] {
  const [year, month] = yearMonth.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from(
    { length: lastDay },
    (_, index) => `${yearMonth}-${String(index + 1).padStart(2, "0")}`,
  );
}

/** 日付キーの曜日（0=日 … 6=土）。キーは暦日なので UTC 曜日で足りる */
export function weekdayIndex(dateKey: string): number {
  return parseWorkDate(dateKey).getUTCDay();
}
