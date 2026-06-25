export const PAID_LEAVE_UNIT_DAYS = [0.5, 1] as const;

export type PaidLeaveUnitDays = (typeof PAID_LEAVE_UNIT_DAYS)[number];

export function formatLeaveDays(days: number): string {
  if (days === 0.5) return "半休（0.5日）";
  if (Number.isInteger(days)) return `${days}日`;
  return `${days}日`;
}

export function formatLeaveDaysShort(days: number): string {
  if (days === 0.5) return "半休";
  if (Number.isInteger(days)) return `${days}日`;
  return `${days}日`;
}

export function parseLeaveUnit(value: string): PaidLeaveUnitDays | null {
  const parsed = Number(value);
  if (parsed === 0.5 || parsed === 1) return parsed;
  return null;
}
