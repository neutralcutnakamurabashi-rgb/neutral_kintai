import type { Prisma } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import type { ClosingPeriod } from "@/lib/admin/context";
import { calculatePayroll } from "@/lib/payroll/calculate";
import { aggregateEmployeeMonths } from "@/lib/monthly/aggregate";
import { prisma } from "@/lib/prisma";

type DbClient = Prisma.TransactionClient | typeof prisma;

export type PayrollInputPatch = {
  allowanceYen?: number;
  commissionYen?: number;
  commuteYen?: number;
  absenceDeductionYen?: number;
};

function parseYen(value: unknown): number | null {
  if (value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const yen = Math.trunc(value);
  if (yen < 0) return null;
  if (yen > 99_999_999) return null;
  return yen;
}

export async function updatePayrollInputs(
  reviewer: SessionUser,
  period: ClosingPeriod,
  employeeId: string,
  patch: PayrollInputPatch,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "給与の手入力はオーナーのみです", status: 403 };
  }
  if (!period.id) {
    return { ok: false, error: "締め期間がありません", status: 409 };
  }
  if (period.status === "closed") {
    return { ok: false, error: "確定済みの期間は変更できません", status: 409 };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId, isActive: true },
    select: { id: true, fullName: true },
  });
  if (!employee) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const data: {
    allowanceYen?: number;
    commissionYen?: number;
    commuteYen?: number;
    absenceDeductionYen?: number;
  } = {};

  for (const key of [
    "allowanceYen",
    "commissionYen",
    "commuteYen",
    "absenceDeductionYen",
  ] as const) {
    if (patch[key] === undefined) continue;
    const yen = parseYen(patch[key]);
    if (yen === null) {
      return { ok: false, error: "金額は0以上の整数で入力してください", status: 400 };
    }
    data[key] = yen;
  }

  if (Object.keys(data).length === 0) {
    return { ok: false, error: "更新する項目がありません", status: 400 };
  }

  await prisma.payrollEntry.upsert({
    where: {
      monthlyCloseId_employeeId: {
        monthlyCloseId: period.id,
        employeeId,
      },
    },
    create: {
      monthlyCloseId: period.id,
      employeeId,
      ...data,
    },
    update: data,
  });

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "PAYROLL_INPUT_UPDATED",
      target: employee.fullName,
      detail: period.label,
    },
  });

  return { ok: true };
}

export async function snapshotPayrollForClose(
  db: DbClient,
  monthlyCloseId: string,
  period: { startDate: Date; endDate: Date },
  employeeIds: string[],
): Promise<void> {
  if (employeeIds.length === 0) return;

  const [employees, aggregates, entries] = await Promise.all([
    db.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        employmentType: true,
        monthlySalary: true,
        hourlyRate: true,
        overtimeRate: true,
        healthInsuranceYen: true,
        pensionInsuranceYen: true,
        employmentInsuranceEnrolled: true,
        residentTaxYen: true,
        dependents: true,
      },
    }),
    aggregateEmployeeMonths(employeeIds, period),
    db.payrollEntry.findMany({
      where: { monthlyCloseId, employeeId: { in: employeeIds } },
    }),
  ]);

  const entryById = new Map(entries.map((item) => [item.employeeId, item]));
  const now = new Date();

  for (const employee of employees) {
    const aggregate = aggregates.get(employee.id);
    const entry = entryById.get(employee.id);
    const calc = calculatePayroll({
      employmentType: employee.employmentType === "MONTHLY" ? "monthly" : "hourly",
      monthlySalary: employee.monthlySalary ?? 0,
      hourlyRate: employee.hourlyRate ?? 0,
      overtimeRate: employee.overtimeRate ?? 0,
      regularHours: (aggregate?.regularMinutes ?? 0) / 60,
      overtimeHours: (aggregate?.overtimeMinutes ?? 0) / 60,
      workingDays: aggregate?.workingDays ?? 0,
      allowanceYen: entry?.allowanceYen ?? 0,
      commissionYen: entry?.commissionYen ?? 0,
      commuteYen: entry?.commuteYen ?? 0,
      absenceDeductionYen: entry?.absenceDeductionYen ?? 0,
      healthInsuranceYen: employee.healthInsuranceYen,
      pensionInsuranceYen: employee.pensionInsuranceYen,
      employmentInsuranceEnrolled: employee.employmentInsuranceEnrolled,
      residentTaxYen: employee.residentTaxYen,
      dependents: employee.dependents,
    });

    await db.payrollEntry.upsert({
      where: {
        monthlyCloseId_employeeId: {
          monthlyCloseId,
          employeeId: employee.id,
        },
      },
      create: {
        monthlyCloseId,
        employeeId: employee.id,
        ...calc,
        calculatedAt: now,
      },
      update: {
        ...calc,
        calculatedAt: now,
      },
    });
  }
}
