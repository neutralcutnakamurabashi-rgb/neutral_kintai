const JST_TIMEZONE = "Asia/Tokyo";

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
