import { computePaidLeaveBalance } from "@/lib/paid-leave/balance";
import {
  formatLeaveDaysShort,
  PAID_LEAVE_UNIT_DAYS,
} from "@/lib/paid-leave/format";
import { registerPaidLeaveUsage } from "@/lib/paid-leave/register-usage";
import { verifyKioskEmployee } from "@/lib/kiosk/verify-employee";
import {
  formatJstDateKey,
  formatJstDateLabel,
  isWithinKioskPaidLeaveWindow,
  shiftWorkDateKey,
} from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";
import {
  sumPaidLeaveGrants,
  sumPaidLeaveUsage,
} from "@/lib/paid-leave/balance";

export type KioskPaidLeaveUsageItem = {
  leaveDate: string;
  leaveDateLabel: string;
  daysLabel: string;
};

export type KioskPaidLeaveSummary = {
  balanceDays: number;
  grantedDays: number;
  usedDays: number;
  recentUsages: KioskPaidLeaveUsageItem[];
  minLeaveDate: string;
  maxLeaveDate: string;
};

export async function getKioskPaidLeaveSummary(input: {
  employeeId: string;
  pin: string;
}): Promise<
  | { ok: true; summary: KioskPaidLeaveSummary }
  | { ok: false; error: string; status: number }
> {
  const employee = await verifyKioskEmployee(input.employeeId, input.pin);
  if (!employee) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  const todayKey = formatJstDateKey(new Date());
  const [grantedDays, usedDays, balanceDays, usages] = await Promise.all([
    sumPaidLeaveGrants(input.employeeId),
    sumPaidLeaveUsage(input.employeeId),
    computePaidLeaveBalance(input.employeeId),
    prisma.paidLeave.findMany({
      where: { employeeId: input.employeeId },
      orderBy: [{ leaveDate: "desc" }, { createdAt: "desc" }],
      take: 5,
    }),
  ]);

  return {
    ok: true,
    summary: {
      balanceDays,
      grantedDays,
      usedDays,
      recentUsages: usages.map((row) => {
        const leaveDate = formatJstDateKey(row.leaveDate);
        return {
          leaveDate,
          leaveDateLabel: formatJstDateLabel(leaveDate),
          daysLabel: formatLeaveDaysShort(row.days),
        };
      }),
      minLeaveDate: shiftWorkDateKey(todayKey, -30),
      maxLeaveDate: shiftWorkDateKey(todayKey, 90),
    },
  };
}

export async function submitKioskPaidLeaveUsage(input: {
  employeeId: string;
  pin: string;
  leaveDateKey: string;
  days: number;
  note?: string | null;
}): Promise<
  | { ok: true; message: string; balanceDays: number; warning?: string }
  | { ok: false; error: string; status: number }
> {
  const employee = await verifyKioskEmployee(input.employeeId, input.pin);
  if (!employee) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  if (!isWithinKioskPaidLeaveWindow(input.leaveDateKey)) {
    return {
      ok: false,
      error: "取得日は過去30日から未来90日の範囲で選んでください",
      status: 400,
    };
  }

  const unit = PAID_LEAVE_UNIT_DAYS.find((value) => value === input.days);
  if (unit === undefined) {
    return {
      ok: false,
      error: "取得日数は1日または半休（0.5日）を選んでください",
      status: 400,
    };
  }

  const registered = await registerPaidLeaveUsage({
    employeeId: input.employeeId,
    leaveDateKey: input.leaveDateKey,
    days: input.days,
    note: input.note?.trim()
      ? input.note.trim()
      : "キオスク申請",
    audit: {
      actorName: employee.fullName,
      action: "PAID_LEAVE_USAGE_KIOSK",
      employeeDisplayName: employee.fullName,
    },
  });
  if (!registered.ok) return registered;

  return {
    ok: true,
    message: `${formatJstDateLabel(input.leaveDateKey)}の${formatLeaveDaysShort(unit)}を登録しました（残 ${formatLeaveDaysShort(registered.balanceDays)}）`,
    balanceDays: registered.balanceDays,
    warning: registered.warning,
  };
}
