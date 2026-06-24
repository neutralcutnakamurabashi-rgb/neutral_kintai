import type { KioskPunchType } from "@/lib/kiosk/types";

const JST_TIMEZONE = "Asia/Tokyo";

export const punchActionLabels: Record<KioskPunchType, string> = {
  CLOCK_IN: "出勤",
  CLOCK_OUT: "退勤",
  BREAK_START: "休憩開始",
  BREAK_END: "休憩終了",
  STORE_MOVE: "移動開始",
};

export function formatPunchTime(date: Date): string {
  return date.toLocaleTimeString("ja-JP", {
    timeZone: JST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatKioskDate(date: Date): string {
  return date.toLocaleDateString("ja-JP", {
    timeZone: JST_TIMEZONE,
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}
