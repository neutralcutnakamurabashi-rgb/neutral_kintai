import type { SessionUser } from "@/lib/auth/types";
import { getClosingPeriod } from "@/lib/admin/context";
import {
  formatJstDateKey,
  parseJstDateTime,
  parseWorkDate,
} from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

export const TIME_PATTERN = /^\d{2}:\d{2}$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export async function assertOwnerCanEditAttendance(
  reviewer: SessionUser,
): Promise<
  | { ok: true; period: Awaited<ReturnType<typeof getClosingPeriod>> }
  | { ok: false; error: string; status: number }
> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "勤怠の修正はオーナーのみ実行できます",
      status: 403,
    };
  }

  const period = await getClosingPeriod();
  if (!period.id || period.status === "closed") {
    return {
      ok: false,
      error: "確定済みの期間には修正できません",
      status: 409,
    };
  }

  return { ok: true, period };
}

export function validateWorkDateInPeriod(
  workDate: string,
  startDate: Date,
  endDate: Date,
): { ok: true } | { ok: false; error: string; status: number } {
  if (!DATE_PATTERN.test(workDate)) {
    return { ok: false, error: "日付の形式が正しくありません", status: 400 };
  }

  const startKey = formatJstDateKey(startDate);
  const endKey = formatJstDateKey(endDate);
  if (workDate < startKey || workDate > endKey) {
    return {
      ok: false,
      error: `${startKey} 〜 ${endKey} の範囲で入力してください`,
      status: 400,
    };
  }

  return { ok: true };
}

export function validateTimeValue(
  value: string,
  label: string,
): { ok: true } | { ok: false; error: string; status: number } {
  if (!TIME_PATTERN.test(value)) {
    return {
      ok: false,
      error: `${label}は HH:mm 形式で入力してください`,
      status: 400,
    };
  }
  return { ok: true };
}

export function parseTimeOnDate(
  workDate: string,
  time: string,
): Date {
  return parseJstDateTime(workDate, time);
}

export async function assertActiveEmployee(
  employeeId: string,
): Promise<
  | { ok: true; employee: { id: string; fullName: string } }
  | { ok: false; error: string; status: number }
> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, fullName: true, isActive: true },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  return { ok: true, employee };
}

export function buildManualDeviceLabel(userId: string): string {
  return `manual:${userId}`;
}

export function workDateToDbDate(workDate: string): Date {
  return parseWorkDate(workDate);
}
