import type { CorrectionStatus, Prisma } from "@prisma/client";

import { canAccessStore } from "@/lib/auth/access";
import type { SessionUser } from "@/lib/auth/types";
import { verifyPin } from "@/lib/auth/password";
import type { CorrectionField, CorrectionReasonId } from "@/lib/corrections";
import {
  correctionFieldLabel,
  correctionReasonLabel,
  fromPrismaCorrectionField,
  fromPrismaCorrectionReason,
  toPrismaCorrectionField,
  toPrismaCorrectionReason,
} from "@/lib/corrections/mappers";
import type { CorrectionContext, CorrectionListItem } from "@/lib/corrections/types";
import { minutesToDisplay } from "@/lib/corrections";
import { findKioskOpenSessions } from "@/lib/kiosk/open-session";
import type { ComputedWorkSession } from "@/lib/time/types";
import {
  applyApprovedCorrections,
  previewCorrectionImpact,
} from "@/lib/time/apply-corrections";
import {
  formatJstDateKey,
  formatJstDateLabel,
  isWithinKioskCorrectionWindow,
  parseWorkDate,
  shiftWorkDateKey,
} from "@/lib/time/dates";
import {
  getContextMinutesForField,
  getCorrectionContextFromSession,
} from "@/lib/time/session-minutes";
import {
  buildEffectiveWorkSession,
  syncWorkSessionForEmployeeDate,
} from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

function formatRequestedAt(date: Date): string {
  return date.toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatWorkDateLabel(workDate: Date): string {
  return workDate.toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
}

function toListItem(
  correction: {
    id: string;
    field: "CLOCK_IN" | "CLOCK_OUT" | "BREAK";
    beforeMinutes: number;
    afterMinutes: number;
    reason: "FORGOT" | "MISTAKE" | "NO_BREAK" | "MISMATCH";
    requestedAt: Date;
    status: CorrectionStatus;
    workDate: Date;
    employee: { fullName: string };
    store: { name: string };
  },
  preview?: { workHoursAfter: string; actualDecimalAfter: number } | null,
): CorrectionListItem {
  const field = fromPrismaCorrectionField(correction.field);
  const reason = fromPrismaCorrectionReason(correction.reason);
  const isDuration = field === "break";

  return {
    id: correction.id,
    employeeName: correction.employee.fullName,
    storeName: correction.store.name,
    date: formatWorkDateLabel(correction.workDate),
    field,
    fieldLabel: correctionFieldLabel(field),
    beforeValue: minutesToDisplay(correction.beforeMinutes, isDuration),
    afterValue: minutesToDisplay(correction.afterMinutes, isDuration),
    reasonLabel: correctionReasonLabel(reason),
    requestedAt: formatRequestedAt(correction.requestedAt),
    status:
      correction.status === "PENDING"
        ? "pending"
        : correction.status === "APPROVED"
          ? "approved"
          : "rejected",
    workHoursAfter: preview?.workHoursAfter,
    actualDecimalAfter: preview?.actualDecimalAfter,
  };
}

async function loadApprovedCorrections(
  employeeId: string,
  workDateKey: string,
) {
  const workDate = parseWorkDate(workDateKey);
  return prisma.correction.findMany({
    where: { employeeId, workDate, status: "APPROVED" },
    select: { field: true, afterMinutes: true },
    orderBy: { reviewedAt: "asc" },
  });
}

function latestApprovedBreakMinutes(
  approved: { field: "CLOCK_IN" | "CLOCK_OUT" | "BREAK"; afterMinutes: number }[],
): number | undefined {
  return [...approved].reverse().find((item) => item.field === "BREAK")
    ?.afterMinutes;
}

async function verifyKioskEmployee(employeeId: string, pin: string) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      name: true,
      pinHash: true,
      isActive: true,
      role: true,
    },
  });

  if (!employee || !employee.isActive) {
    return null;
  }

  const valid = await verifyPin(pin, employee.pinHash);
  if (!valid) return null;

  return employee;
}

async function resolveSessionStoreId(
  employeeId: string,
  computed: ComputedWorkSession,
  fallbackStoreId: string,
): Promise<string> {
  if (computed.activeStoreId) {
    return computed.activeStoreId;
  }

  const segmentStoreId = computed.segments.find(
    (segment) => segment.type === "WORK" && segment.storeId,
  )?.storeId;
  if (segmentStoreId) {
    return segmentStoreId;
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { homeStoreId: true },
  });

  return employee?.homeStoreId ?? fallbackStoreId;
}

export type KioskCorrectionDateOption = {
  workDateKey: string;
  workDateLabel: string;
  isOpenPastSession: boolean;
};

async function resolveKioskCorrectionTarget(input: {
  employeeId: string;
  storeId: string;
  workDateKey?: string;
}): Promise<
  | {
      workDateKey: string;
      correctionStoreId: string;
      isOpenPastSession: boolean;
      isRecentPastSession: boolean;
    }
  | { error: string; status: number }
> {
  const todayKey = formatJstDateKey(new Date());
  const workDateKey = input.workDateKey ?? todayKey;

  if (!isWithinKioskCorrectionWindow(workDateKey, todayKey)) {
    return {
      error: "修正申請できるのは本日または前日の勤務のみです",
      status: 400,
    };
  }

  const openSessions = await findKioskOpenSessions(input.employeeId);
  const openSession = openSessions.find(
    (session) => session.workDateKey === workDateKey,
  );

  if (openSession) {
    if (openSession.pendingClockOutCorrection) {
      return { error: "この日の退勤修正はすでに申請中です", status: 409 };
    }
    return {
      workDateKey,
      correctionStoreId: openSession.storeId,
      isOpenPastSession: true,
      isRecentPastSession: false,
    };
  }

  const computed = await buildEffectiveWorkSession(input.employeeId, workDateKey);
  if (!computed?.startedAt) {
    return {
      error:
        workDateKey === todayKey
          ? "本日の出勤打刻がありません"
          : "対象日の出勤打刻がありません",
      status: 400,
    };
  }

  return {
    workDateKey,
    correctionStoreId: await resolveSessionStoreId(
      input.employeeId,
      computed,
      input.storeId,
    ),
    isOpenPastSession: false,
    isRecentPastSession: workDateKey !== todayKey,
  };
}

export async function getKioskCorrectionEligibleDates(input: {
  employeeId: string;
  pin: string;
}): Promise<
  | { ok: true; dates: KioskCorrectionDateOption[] }
  | { ok: false; error: string; status: number }
> {
  const employee = await verifyKioskEmployee(input.employeeId, input.pin);
  if (!employee) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  const todayKey = formatJstDateKey(new Date());
  const candidateKeys = [todayKey, shiftWorkDateKey(todayKey, -1)];
  const openSessions = await findKioskOpenSessions(input.employeeId);
  const dates: KioskCorrectionDateOption[] = [];

  for (const workDateKey of candidateKeys) {
    const openSession = openSessions.find(
      (session) => session.workDateKey === workDateKey,
    );
    if (openSession) {
      if (openSession.pendingClockOutCorrection) {
        continue;
      }
      dates.push({
        workDateKey,
        workDateLabel: openSession.workDateLabel,
        isOpenPastSession: true,
      });
      continue;
    }

    const computed = await buildEffectiveWorkSession(input.employeeId, workDateKey);
    if (!computed?.startedAt) {
      continue;
    }

    dates.push({
      workDateKey,
      workDateLabel: formatJstDateLabel(workDateKey),
      isOpenPastSession: false,
    });
  }

  return { ok: true, dates };
}

export async function getKioskCorrectionContext(input: {
  employeeId: string;
  pin: string;
  storeId: string;
  workDateKey?: string;
}): Promise<CorrectionContext | { error: string; status: number }> {
  const employee = await verifyKioskEmployee(input.employeeId, input.pin);
  if (!employee) {
    return { error: "PINが正しくありません", status: 401 };
  }

  const target = await resolveKioskCorrectionTarget({
    employeeId: input.employeeId,
    storeId: input.storeId,
    workDateKey: input.workDateKey,
  });
  if ("error" in target) {
    return target;
  }

  const computed = await buildEffectiveWorkSession(
    input.employeeId,
    target.workDateKey,
  );

  if (!computed?.startedAt) {
    return {
      error: target.isOpenPastSession
        ? "対象日の出勤打刻がありません"
        : target.isRecentPastSession
          ? "前日の出勤打刻がありません"
          : "本日の出勤打刻がありません",
      status: 400,
    };
  }

  const approved = await loadApprovedCorrections(
    input.employeeId,
    target.workDateKey,
  );

  return {
    ...getCorrectionContextFromSession(
      computed,
      target.workDateKey,
      target.correctionStoreId,
      { approvedBreakMinutes: latestApprovedBreakMinutes(approved) },
    ),
    isOpenPastSession: target.isOpenPastSession,
    isRecentPastSession: target.isRecentPastSession,
  };
}

export async function submitKioskCorrection(input: {
  employeeId: string;
  pin: string;
  storeId: string;
  workDateKey?: string;
  field: CorrectionField;
  afterMinutes: number;
  reason: CorrectionReasonId;
}): Promise<{ ok: true } | { error: string; status: number }> {
  const employee = await verifyKioskEmployee(input.employeeId, input.pin);
  if (!employee) {
    return { error: "PINが正しくありません", status: 401 };
  }

  const target = await resolveKioskCorrectionTarget({
    employeeId: input.employeeId,
    storeId: input.storeId,
    workDateKey: input.workDateKey,
  });
  if ("error" in target) {
    return target;
  }

  const workDateKey = target.workDateKey;
  const workDate = parseWorkDate(workDateKey);
  const computed = await buildEffectiveWorkSession(input.employeeId, workDateKey);

  if (!computed?.startedAt) {
    return {
      error: target.isOpenPastSession
        ? "対象日の出勤打刻がありません"
        : target.isRecentPastSession
          ? "前日の出勤打刻がありません"
          : "本日の出勤打刻がありません",
      status: 400,
    };
  }

  const approved = await loadApprovedCorrections(input.employeeId, workDateKey);
  const context = getCorrectionContextFromSession(
    computed,
    workDateKey,
    target.correctionStoreId,
    { approvedBreakMinutes: latestApprovedBreakMinutes(approved) },
  );
  const beforeMinutes = getContextMinutesForField(context, input.field);

  if (beforeMinutes === input.afterMinutes) {
    return { error: "変更内容がありません", status: 400 };
  }

  const session = await prisma.workSession.findUnique({
    where: {
      employeeId_workDate: {
        employeeId: input.employeeId,
        workDate,
      },
    },
    select: { id: true },
  });

  const existingPending = await prisma.correction.findFirst({
    where: {
      employeeId: input.employeeId,
      workDate,
      field: toPrismaCorrectionField(input.field),
      status: "PENDING",
    },
    select: { id: true },
  });

  if (existingPending) {
    return { error: "同じ項目の申請が承認待ちです", status: 409 };
  }

  await prisma.correction.create({
    data: {
      employeeId: input.employeeId,
      sessionId: session?.id,
      storeId: target.correctionStoreId,
      workDate,
      field: toPrismaCorrectionField(input.field),
      beforeMinutes,
      afterMinutes: input.afterMinutes,
      reason: toPrismaCorrectionReason(input.reason),
    },
  });

  return { ok: true };
}

function buildStoreFilter(session: SessionUser): Prisma.CorrectionWhereInput {
  if (session.role === "OWNER") return {};
  if (session.role === "MANAGER" && session.storeId) {
    return { storeId: session.storeId };
  }
  return { id: "__none__" };
}

export async function listCorrectionsForAdmin(session: SessionUser): Promise<{
  pending: CorrectionListItem[];
  done: CorrectionListItem[];
}> {
  const storeFilter = buildStoreFilter(session);

  const corrections = await prisma.correction.findMany({
    where: storeFilter,
    include: {
      employee: { select: { fullName: true } },
      store: { select: { name: true } },
    },
    orderBy: { requestedAt: "desc" },
  });

  const pendingCorrections = corrections
    .filter((correction) => correction.status === "PENDING")
    .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
  const doneCorrections = corrections.filter(
    (correction) => correction.status !== "PENDING",
  );

  const pending: CorrectionListItem[] = [];
  const done: CorrectionListItem[] = [];

  for (const correction of pendingCorrections) {
    const workDateKey = formatJstDateKey(correction.workDate);
    const computed = await buildEffectiveWorkSession(
      correction.employeeId,
      workDateKey,
    );

    let preview = null;
    if (computed) {
      const approved = await loadApprovedCorrections(
        correction.employeeId,
        workDateKey,
      );
      preview = previewCorrectionImpact(computed, workDateKey, approved, {
        field: correction.field,
        afterMinutes: correction.afterMinutes,
      });
    }

    pending.push(toListItem(correction, preview));
  }

  for (const correction of doneCorrections) {
    done.push(toListItem(correction));
  }

  return { pending, done };
}

export async function reviewCorrection(input: {
  correctionId: string;
  action: "approve" | "reject";
  reviewer: SessionUser;
}): Promise<
  | { ok: true; message: string }
  | { error: string; status: number }
> {
  const correction = await prisma.correction.findUnique({
    where: { id: input.correctionId },
    include: {
      employee: { select: { fullName: true, name: true } },
      store: { select: { name: true } },
    },
  });

  if (!correction) {
    return { error: "申請が見つかりません", status: 404 };
  }

  if (correction.status !== "PENDING") {
    return { error: "この申請はすでに処理済みです", status: 409 };
  }

  if (!canAccessStore(input.reviewer, correction.storeId)) {
    return { error: "この申請を処理する権限がありません", status: 403 };
  }

  const workDateKey = formatJstDateKey(correction.workDate);
  const field = fromPrismaCorrectionField(correction.field);
  const fieldLabel = correctionFieldLabel(field);
  const afterValue = minutesToDisplay(
    correction.afterMinutes,
    field === "break",
  );

  await prisma.$transaction(async (tx) => {
    await tx.correction.update({
      where: { id: correction.id },
      data: {
        status: input.action === "approve" ? "APPROVED" : "REJECTED",
        reviewedAt: new Date(),
        reviewedById: input.reviewer.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: input.reviewer.userId,
        actorName: input.reviewer.displayName,
        action:
          input.action === "approve"
            ? "CORRECTION_APPROVED"
            : "CORRECTION_REJECTED",
        target: `${correction.employee.fullName} ${formatWorkDateLabel(correction.workDate)}`,
        detail: `${fieldLabel} → ${afterValue}`,
      },
    });
  });

  if (input.action === "approve") {
    await syncWorkSessionForEmployeeDate(
      correction.employeeId,
      workDateKey,
    );
  }

  const message =
    input.action === "approve"
      ? `${correction.employee.name}の${fieldLabel}を ${afterValue} に更新しました`
      : `${correction.employee.name}の申請を却下しました`;

  return { ok: true, message };
}
