import { computePaidLeaveBalance } from "@/lib/paid-leave/balance";
import { formatLeaveDaysShort, parseLeaveUnit } from "@/lib/paid-leave/format";
import { parseWorkDate } from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type RegisterPaidLeaveUsageInput = {
  employeeId: string;
  leaveDateKey: string;
  days: number;
  note?: string | null;
  audit: {
    userId?: string | null;
    actorName: string;
    action?: string;
    employeeDisplayName: string;
  };
};

export async function registerPaidLeaveUsage(
  input: RegisterPaidLeaveUsageInput,
): Promise<
  | { ok: true; balanceDays: number; warning?: string }
  | { ok: false; error: string; status: number }
> {
  if (!DATE_PATTERN.test(input.leaveDateKey)) {
    return { ok: false, error: "取得日の形式が正しくありません", status: 400 };
  }

  const unit = parseLeaveUnit(String(input.days));
  if (!unit) {
    return {
      ok: false,
      error: "取得日数は1日または半休（0.5日）を選んでください",
      status: 400,
    };
  }

  const note = input.note?.trim() || null;
  const balanceBefore = await computePaidLeaveBalance(input.employeeId);
  if (balanceBefore < unit) {
    return {
      ok: false,
      error: `残数が不足しています（残 ${formatLeaveDaysShort(balanceBefore)} / 取得 ${formatLeaveDaysShort(unit)}）`,
      status: 400,
    };
  }

  const leaveDate = parseWorkDate(input.leaveDateKey);
  const existing = await prisma.paidLeave.findUnique({
    where: {
      employeeId_leaveDate: {
        employeeId: input.employeeId,
        leaveDate,
      },
    },
  });
  if (existing) {
    return { ok: false, error: "この日付の取得はすでに登録されています", status: 409 };
  }

  const workSession = await prisma.workSession.findUnique({
    where: {
      employeeId_workDate: {
        employeeId: input.employeeId,
        workDate: leaveDate,
      },
    },
    select: { id: true },
  });

  const auditAction = input.audit.action ?? "PAID_LEAVE_USAGE";

  await prisma.$transaction(async (tx) => {
    await tx.paidLeave.create({
      data: {
        employeeId: input.employeeId,
        leaveDate,
        days: unit,
        note,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: input.audit.userId ?? null,
        actorName: input.audit.actorName,
        action: auditAction,
        target: input.audit.employeeDisplayName,
        detail: `${input.leaveDateKey} / ${formatLeaveDaysShort(unit)}${note ? ` / ${note}` : ""}`,
      },
    });
  });

  const balanceDays = await computePaidLeaveBalance(input.employeeId);

  return {
    ok: true,
    balanceDays,
    warning: workSession
      ? "同じ日に勤怠記録があります。内容を確認してください。"
      : undefined,
  };
}
