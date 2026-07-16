import type { SessionUser } from "@/lib/auth/types";
import { getClosingPeriod } from "@/lib/admin/context";
import {
  formatJstDateKey,
  getJstDayBounds,
  parseJstDateTime,
  parseWorkDate,
} from "@/lib/time/dates";
import { minutesToDecimalHours } from "@/lib/time/compute-session";
import { AUTO_BREAK_MINUTES } from "@/lib/time/constants";
import { syncWorkSessionForEmployeeDate } from "@/lib/time/sync-session";
import {
  recordOwnerBreakOverride,
  validateBreakMinutes,
} from "@/lib/admin/attendance-shared";
import { prisma } from "@/lib/prisma";

export type ManualAttendanceInput = {
  employeeId: string;
  storeId: string;
  workDate: string;
  clockIn: string;
  clockOut: string;
  breakMinutes?: number;
};

export type ManualAttendanceResult =
  | {
      ok: true;
      message: string;
      workHours: string;
      actualDecimal: number;
    }
  | {
      ok: false;
      error: string;
      status: number;
    };

const TIME_PATTERN = /^\d{2}:\d{2}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isDateInPeriod(
  workDateKey: string,
  startDate: Date,
  endDate: Date,
): boolean {
  const startKey = formatJstDateKey(startDate);
  const endKey = formatJstDateKey(endDate);
  return workDateKey >= startKey && workDateKey <= endKey;
}

function formatWorkHours(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

export async function createManualAttendance(
  reviewer: SessionUser,
  input: ManualAttendanceInput,
): Promise<ManualAttendanceResult> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "勤怠の手動登録はオーナーのみ実行できます",
      status: 403,
    };
  }

  const { employeeId, storeId, workDate, clockIn, clockOut } = input;

  if (!employeeId || !storeId || !workDate || !clockIn || !clockOut) {
    return { ok: false, error: "入力が不足しています", status: 400 };
  }

  if (!DATE_PATTERN.test(workDate)) {
    return { ok: false, error: "日付の形式が正しくありません", status: 400 };
  }

  if (!TIME_PATTERN.test(clockIn) || !TIME_PATTERN.test(clockOut)) {
    return { ok: false, error: "時刻は HH:mm 形式で入力してください", status: 400 };
  }

  const breakMinutes = input.breakMinutes ?? AUTO_BREAK_MINUTES;
  const breakCheck = validateBreakMinutes(breakMinutes);
  if (!breakCheck.ok) return breakCheck;

  const period = await getClosingPeriod();
  if (!period.id || period.status === "closed") {
    return {
      ok: false,
      error: "確定済みの期間には登録できません",
      status: 409,
    };
  }

  if (!isDateInPeriod(workDate, period.startDate, period.endDate)) {
    return {
      ok: false,
      error: `${period.label}（${formatJstDateKey(period.startDate)} 〜 ${formatJstDateKey(period.endDate)}）の範囲で入力してください`,
      status: 400,
    };
  }

  const clockInAt = parseJstDateTime(workDate, clockIn);
  const clockOutAt = parseJstDateTime(workDate, clockOut);

  if (clockOutAt <= clockInAt) {
    return {
      ok: false,
      error: "退社時刻は出社時刻より後にしてください",
      status: 400,
    };
  }

  const [employee, store] = await Promise.all([
    prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, fullName: true, isActive: true, role: true },
    }),
    prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true },
    }),
  ]);

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  if (!store) {
    return { ok: false, error: "店舗が見つかりません", status: 404 };
  }

  const { start, end } = getJstDayBounds(workDate);
  const deviceLabel = `manual:${reviewer.userId}`;

  await prisma.$transaction(async (tx) => {
    await tx.timeEntry.deleteMany({
      where: {
        employeeId,
        recordedAt: { gte: start, lt: end },
      },
    });

    await tx.correction.deleteMany({
      where: {
        employeeId,
        workDate: parseWorkDate(workDate),
      },
    });

    await tx.timeEntry.createMany({
      data: [
        {
          employeeId,
          storeId,
          type: "CLOCK_IN",
          recordedAt: clockInAt,
          deviceLabel,
        },
        {
          employeeId,
          storeId,
          type: "CLOCK_OUT",
          recordedAt: clockOutAt,
          deviceLabel,
        },
      ],
    });

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "ATTENDANCE_MANUAL",
        target: `${employee.fullName} / ${workDate}`,
        detail: `${clockIn}〜${clockOut}`,
      },
    });
  });

  await recordOwnerBreakOverride(
    reviewer,
    employeeId,
    storeId,
    workDate,
    breakMinutes,
  );

  const computed = await syncWorkSessionForEmployeeDate(employeeId, workDate);

  if (!computed?.totalWorkMinutes) {
    return {
      ok: false,
      error: "勤怠の集計に失敗しました",
      status: 500,
    };
  }

  const actualDecimal = minutesToDecimalHours(computed.totalWorkMinutes);

  return {
    ok: true,
    message: `${employee.fullName} の ${workDate} を登録しました`,
    workHours: formatWorkHours(computed.totalWorkMinutes),
    actualDecimal,
  };
}

export type DeleteManualAttendanceInput = {
  employeeId: string;
  workDate: string;
};

export type DeleteManualAttendanceResult =
  | { ok: true; message: string }
  | { ok: false; error: string; status: number };

export async function deleteManualAttendance(
  reviewer: SessionUser,
  input: DeleteManualAttendanceInput,
): Promise<DeleteManualAttendanceResult> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "勤怠の削除はオーナーのみ実行できます",
      status: 403,
    };
  }

  const { employeeId, workDate } = input;

  if (!employeeId || !workDate) {
    return { ok: false, error: "入力が不足しています", status: 400 };
  }

  if (!DATE_PATTERN.test(workDate)) {
    return { ok: false, error: "日付の形式が正しくありません", status: 400 };
  }

  const period = await getClosingPeriod();
  if (!period.id || period.status === "closed") {
    return {
      ok: false,
      error: "確定済みの期間には操作できません",
      status: 409,
    };
  }

  if (!isDateInPeriod(workDate, period.startDate, period.endDate)) {
    return {
      ok: false,
      error: `${period.label}（${formatJstDateKey(period.startDate)} 〜 ${formatJstDateKey(period.endDate)}）の範囲で操作してください`,
      status: 400,
    };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, fullName: true, isActive: true },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const { start, end } = getJstDayBounds(workDate);

  await prisma.$transaction(async (tx) => {
    await tx.timeEntry.deleteMany({
      where: {
        employeeId,
        recordedAt: { gte: start, lt: end },
      },
    });

    await tx.correction.deleteMany({
      where: {
        employeeId,
        workDate: parseWorkDate(workDate),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "ATTENDANCE_DELETED",
        target: `${employee.fullName} / ${workDate}`,
        detail: "勤怠記録を削除",
      },
    });
  });

  await syncWorkSessionForEmployeeDate(employeeId, workDate);

  return {
    ok: true,
    message: `${employee.fullName} の ${workDate} の勤怠記録を削除しました`,
  };
}
