import type { SessionUser } from "@/lib/auth/types";
import { canAccessStore } from "@/lib/auth/access";
import { computePaidLeaveBalance } from "@/lib/paid-leave/balance";
import { registerPaidLeaveUsage } from "@/lib/paid-leave/register-usage";
import { formatLeaveDaysShort, parseLeaveUnit } from "@/lib/paid-leave/format";
import {
  formatJstDateKey,
  formatJstDateLabel,
  isWithinKioskPaidLeaveWindow,
  parseWorkDate,
} from "@/lib/time/dates";
import { EMPLOYEE_ORDER_BY } from "@/lib/employee/sort-order";
import { prisma } from "@/lib/prisma";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type PaidLeaveGrantItem = {
  id: string;
  grantDate: string;
  grantDateLabel: string;
  days: number;
  daysLabel: string;
  note: string | null;
};

export type PaidLeaveUsageItem = {
  id: string;
  leaveDate: string;
  leaveDateLabel: string;
  days: number;
  daysLabel: string;
  note: string | null;
};

export type PaidLeaveEmployeeOverview = {
  employeeId: string;
  employeeName: string;
  homeStoreName: string;
  grantedDays: number;
  usedDays: number;
  balanceDays: number;
};

export type PaidLeaveEmployeeDetail = PaidLeaveEmployeeOverview & {
  grants: PaidLeaveGrantItem[];
  usages: PaidLeaveUsageItem[];
};

function assertOwner(
  reviewer: SessionUser,
): { ok: true } | { ok: false; error: string; status: number } {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "有給の登録・削除はオーナーのみ実行できます",
      status: 403,
    };
  }
  return { ok: true };
}

async function assertEmployeeAccess(
  reviewer: SessionUser,
  employeeId: string,
): Promise<
  | { ok: true; employee: { id: string; fullName: string; homeStoreId: string } }
  | { ok: false; error: string; status: number }
> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, fullName: true, homeStoreId: true, isActive: true },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  if (!canAccessStore(reviewer, employee.homeStoreId)) {
    return { ok: false, error: "この従業員を操作する権限がありません", status: 403 };
  }

  return { ok: true, employee };
}

function validateDaysInput(
  days: number,
  label: string,
): { ok: true } | { ok: false; error: string; status: number } {
  if (!Number.isFinite(days) || days <= 0) {
    return { ok: false, error: `${label}は0より大きい数値で入力してください`, status: 400 };
  }
  if (days > 365) {
    return { ok: false, error: `${label}が大きすぎます`, status: 400 };
  }
  return { ok: true };
}

function validateDateKey(
  value: string,
  label: string,
): { ok: true; dateKey: string } | { ok: false; error: string; status: number } {
  if (!DATE_PATTERN.test(value)) {
    return { ok: false, error: `${label}の形式が正しくありません`, status: 400 };
  }
  return { ok: true, dateKey: value };
}

function mapGrant(record: {
  id: string;
  grantDate: Date;
  days: number;
  note: string | null;
}): PaidLeaveGrantItem {
  const grantDate = formatJstDateKey(record.grantDate);
  return {
    id: record.id,
    grantDate,
    grantDateLabel: formatJstDateLabel(grantDate),
    days: record.days,
    daysLabel: formatLeaveDaysShort(record.days),
    note: record.note,
  };
}

function mapUsage(record: {
  id: string;
  leaveDate: Date;
  days: number;
  note: string | null;
}): PaidLeaveUsageItem {
  const leaveDate = formatJstDateKey(record.leaveDate);
  return {
    id: record.id,
    leaveDate,
    leaveDateLabel: formatJstDateLabel(leaveDate),
    days: record.days,
    daysLabel: formatLeaveDaysShort(record.days),
    note: record.note,
  };
}

async function buildOverview(
  employee: {
    id: string;
    fullName: string;
    homeStore: { name: string };
  },
): Promise<PaidLeaveEmployeeOverview> {
  const [grantedDays, usedDays, balanceDays] = await Promise.all([
    prisma.paidLeaveGrant
      .aggregate({ where: { employeeId: employee.id }, _sum: { days: true } })
      .then((result) => result._sum.days ?? 0),
    prisma.paidLeave
      .aggregate({ where: { employeeId: employee.id }, _sum: { days: true } })
      .then((result) => result._sum.days ?? 0),
    computePaidLeaveBalance(employee.id),
  ]);

  return {
    employeeId: employee.id,
    employeeName: employee.fullName,
    homeStoreName: employee.homeStore.name,
    grantedDays,
    usedDays,
    balanceDays,
  };
}

export async function getPaidLeaveOverview(
  reviewer: SessionUser,
): Promise<PaidLeaveEmployeeOverview[]> {
  const employees = await prisma.employee.findMany({
    where: {
      isActive: true,
      ...(reviewer.role === "MANAGER" && reviewer.storeId
        ? { homeStoreId: reviewer.storeId }
        : {}),
    },
    include: { homeStore: { select: { name: true } } },
    orderBy: EMPLOYEE_ORDER_BY,
  });

  return Promise.all(employees.map((employee) => buildOverview(employee)));
}

export async function getPaidLeaveDetail(
  reviewer: SessionUser,
  employeeId: string,
): Promise<
  | { ok: true; detail: PaidLeaveEmployeeDetail }
  | { ok: false; error: string; status: number }
> {
  const access = await assertEmployeeAccess(reviewer, employeeId);
  if (!access.ok) return access;

  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: employeeId },
    include: { homeStore: { select: { name: true } } },
  });

  const [overview, grants, usages] = await Promise.all([
    buildOverview(employee),
    prisma.paidLeaveGrant.findMany({
      where: { employeeId },
      orderBy: [{ grantDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.paidLeave.findMany({
      where: { employeeId },
      orderBy: [{ leaveDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  return {
    ok: true,
    detail: {
      ...overview,
      grants: grants.map(mapGrant),
      usages: usages.map(mapUsage),
    },
  };
}

export async function createPaidLeaveGrant(
  reviewer: SessionUser,
  input: {
    employeeId: string;
    grantDate: string;
    days: number;
    note?: string | null;
  },
): Promise<
  | { ok: true; message: string; balanceDays: number }
  | { ok: false; error: string; status: number }
> {
  const ownerCheck = assertOwner(reviewer);
  if (!ownerCheck.ok) return ownerCheck;

  const access = await assertEmployeeAccess(reviewer, input.employeeId);
  if (!access.ok) return access;

  const dateCheck = validateDateKey(input.grantDate, "付与日");
  if (!dateCheck.ok) return dateCheck;

  const daysCheck = validateDaysInput(input.days, "付与日数");
  if (!daysCheck.ok) return daysCheck;

  const note = input.note?.trim() || null;

  await prisma.$transaction(async (tx) => {
    await tx.paidLeaveGrant.create({
      data: {
        employeeId: input.employeeId,
        grantDate: parseWorkDate(dateCheck.dateKey),
        days: input.days,
        note,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "PAID_LEAVE_GRANT",
        target: access.employee.fullName,
        detail: `${dateCheck.dateKey} / ${formatLeaveDaysShort(input.days)}${note ? ` / ${note}` : ""}`,
      },
    });
  });

  const balanceDays = await computePaidLeaveBalance(input.employeeId);

  return {
    ok: true,
    message: `${access.employee.fullName} に ${formatLeaveDaysShort(input.days)} を付与しました`,
    balanceDays,
  };
}

export async function createPaidLeaveUsage(
  reviewer: SessionUser,
  input: {
    employeeId: string;
    leaveDate: string;
    days: number;
    note?: string | null;
  },
): Promise<
  | { ok: true; message: string; balanceDays: number; warning?: string }
  | { ok: false; error: string; status: number }
> {
  const ownerCheck = assertOwner(reviewer);
  if (!ownerCheck.ok) return ownerCheck;

  const access = await assertEmployeeAccess(reviewer, input.employeeId);
  if (!access.ok) return access;

  const dateCheck = validateDateKey(input.leaveDate, "取得日");
  if (!dateCheck.ok) return dateCheck;

  const registered = await registerPaidLeaveUsage({
    employeeId: input.employeeId,
    leaveDateKey: dateCheck.dateKey,
    days: input.days,
    note: input.note,
    audit: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      employeeDisplayName: access.employee.fullName,
    },
  });
  if (!registered.ok) return registered;

  const unit = parseLeaveUnit(String(input.days)) ?? 1;

  return {
    ok: true,
    message: `${access.employee.fullName} の ${formatLeaveDaysShort(unit)} を登録しました`,
    balanceDays: registered.balanceDays,
    warning: registered.warning,
  };
}

async function resolveLinkedEmployeeId(
  reviewer: SessionUser,
): Promise<
  | { ok: true; employeeId: string }
  | { ok: false; error: string; status: number }
> {
  const user = await prisma.user.findUnique({
    where: { id: reviewer.userId },
    select: { employeeId: true },
  });

  if (!user?.employeeId) {
    return {
      ok: false,
      error:
        "ログインアカウントと従業員が紐づいていません。オーナーに連絡してください",
      status: 403,
    };
  }

  return { ok: true, employeeId: user.employeeId };
}

/** 店長など、管理画面から本人の有給取得のみ登録 */
export async function createPaidLeaveSelfUsage(
  reviewer: SessionUser,
  input: {
    employeeId: string;
    leaveDate: string;
    days: number;
    note?: string | null;
  },
): Promise<
  | { ok: true; message: string; balanceDays: number; warning?: string }
  | { ok: false; error: string; status: number }
> {
  if (reviewer.role !== "MANAGER") {
    return {
      ok: false,
      error: "本人の有給取得は店長アカウントからのみ登録できます",
      status: 403,
    };
  }

  const linked = await resolveLinkedEmployeeId(reviewer);
  if (!linked.ok) return linked;

  if (input.employeeId !== linked.employeeId) {
    return {
      ok: false,
      error: "他の従業員の有給は登録できません。自分の取得のみ登録できます",
      status: 403,
    };
  }

  const access = await assertEmployeeAccess(reviewer, linked.employeeId);
  if (!access.ok) return access;

  const dateCheck = validateDateKey(input.leaveDate, "取得日");
  if (!dateCheck.ok) return dateCheck;

  if (!isWithinKioskPaidLeaveWindow(dateCheck.dateKey)) {
    return {
      ok: false,
      error: "取得日は過去30日から未来90日の範囲で選んでください",
      status: 400,
    };
  }

  const registered = await registerPaidLeaveUsage({
    employeeId: linked.employeeId,
    leaveDateKey: dateCheck.dateKey,
    days: input.days,
    note: input.note?.trim() ? input.note.trim() : "管理画面（本人申請）",
    audit: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "PAID_LEAVE_USAGE_SELF",
      employeeDisplayName: access.employee.fullName,
    },
  });
  if (!registered.ok) return registered;

  const unit = parseLeaveUnit(String(input.days)) ?? 1;

  return {
    ok: true,
    message: `${formatJstDateLabel(dateCheck.dateKey)}の${formatLeaveDaysShort(unit)}を登録しました（残 ${formatLeaveDaysShort(registered.balanceDays)}）`,
    balanceDays: registered.balanceDays,
    warning: registered.warning,
  };
}

export async function deletePaidLeaveGrant(
  reviewer: SessionUser,
  grantId: string,
): Promise<
  | { ok: true; message: string }
  | { ok: false; error: string; status: number }
> {
  const ownerCheck = assertOwner(reviewer);
  if (!ownerCheck.ok) return ownerCheck;

  const grant = await prisma.paidLeaveGrant.findUnique({
    where: { id: grantId },
    include: { employee: { select: { fullName: true, homeStoreId: true } } },
  });
  if (!grant) {
    return { ok: false, error: "付与記録が見つかりません", status: 404 };
  }

  if (!canAccessStore(reviewer, grant.employee.homeStoreId)) {
    return { ok: false, error: "この記録を削除する権限がありません", status: 403 };
  }

  await prisma.$transaction(async (tx) => {
    await tx.paidLeaveGrant.delete({ where: { id: grantId } });
    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "PAID_LEAVE_GRANT_DELETE",
        target: grant.employee.fullName,
        detail: `${formatJstDateKey(grant.grantDate)} / ${formatLeaveDaysShort(grant.days)}`,
      },
    });
  });

  return { ok: true, message: "付与記録を削除しました" };
}

export async function deletePaidLeaveUsage(
  reviewer: SessionUser,
  usageId: string,
): Promise<
  | { ok: true; message: string }
  | { ok: false; error: string; status: number }
> {
  const ownerCheck = assertOwner(reviewer);
  if (!ownerCheck.ok) return ownerCheck;

  const usage = await prisma.paidLeave.findUnique({
    where: { id: usageId },
    include: { employee: { select: { fullName: true, homeStoreId: true } } },
  });
  if (!usage) {
    return { ok: false, error: "取得記録が見つかりません", status: 404 };
  }

  if (!canAccessStore(reviewer, usage.employee.homeStoreId)) {
    return { ok: false, error: "この記録を削除する権限がありません", status: 403 };
  }

  await prisma.$transaction(async (tx) => {
    await tx.paidLeave.delete({ where: { id: usageId } });
    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "PAID_LEAVE_USAGE_DELETE",
        target: usage.employee.fullName,
        detail: `${formatJstDateKey(usage.leaveDate)} / ${formatLeaveDaysShort(usage.days)}`,
      },
    });
  });

  return { ok: true, message: "取得記録を削除しました" };
}
