import type { SessionUser } from "@/lib/auth/types";
import type { ClosingPeriod } from "@/lib/admin/context";
import { getAdminEmployees } from "@/lib/admin/queries";
import { aggregateEmployeeMonths } from "@/lib/monthly/aggregate";
import {
  calculatePayroll,
  type PayrollCalcResult,
} from "@/lib/payroll/calculate";
import { prisma } from "@/lib/prisma";

export type PayrollRow = PayrollCalcResult & {
  employeeId: string;
  employeeName: string;
  employmentType: "hourly" | "monthly";
  source: "live" | "closed";
};

export async function getPayrollRows(
  session: SessionUser,
  period: ClosingPeriod,
): Promise<PayrollRow[]> {
  if (!period.id) return [];

  const employees = await getAdminEmployees(session);
  const employeeIds = employees.map((employee) => employee.id);

  const [masters, aggregates, entries] = await Promise.all([
    prisma.employee.findMany({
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
    prisma.payrollEntry.findMany({
      where: {
        monthlyCloseId: period.id,
        employeeId: { in: employeeIds },
      },
    }),
  ]);

  const masterById = new Map(masters.map((item) => [item.id, item]));
  const entryById = new Map(entries.map((item) => [item.employeeId, item]));
  const closed = period.status === "closed";

  return employees.map((employee) => {
    const master = masterById.get(employee.id);
    const entry = entryById.get(employee.id);
    const aggregate = aggregates.get(employee.id);
    const employmentType =
      master?.employmentType === "MONTHLY" ? "monthly" : "hourly";

    if (closed && entry?.calculatedAt) {
      return {
        employeeId: employee.id,
        employeeName: employee.fullName,
        employmentType,
        source: "closed",
        regularHours: entry.regularHours,
        overtimeHours: entry.overtimeHours,
        workingDays: entry.workingDays,
        basePayYen: entry.basePayYen,
        overtimePayYen: entry.overtimePayYen,
        allowanceYen: entry.allowanceYen,
        commissionYen: entry.commissionYen,
        commuteYen: entry.commuteYen,
        absenceDeductionYen: entry.absenceDeductionYen,
        grossPayYen: entry.grossPayYen,
        employmentInsuranceYen: entry.employmentInsuranceYen,
        healthInsuranceYen: entry.healthInsuranceYen,
        pensionInsuranceYen: entry.pensionInsuranceYen,
        residentTaxYen: entry.residentTaxYen,
        incomeTaxYen: entry.incomeTaxYen,
        deductionTotalYen: entry.deductionTotalYen,
        netPayYen: entry.netPayYen,
      };
    }

    const calc = calculatePayroll({
      employmentType,
      monthlySalary: master?.monthlySalary ?? 0,
      hourlyRate: master?.hourlyRate ?? 0,
      overtimeRate: master?.overtimeRate ?? 0,
      regularHours: (aggregate?.regularMinutes ?? 0) / 60,
      overtimeHours: (aggregate?.overtimeMinutes ?? 0) / 60,
      workingDays: aggregate?.workingDays ?? 0,
      allowanceYen: entry?.allowanceYen ?? 0,
      commissionYen: entry?.commissionYen ?? 0,
      commuteYen: entry?.commuteYen ?? 0,
      absenceDeductionYen: entry?.absenceDeductionYen ?? 0,
      healthInsuranceYen: master?.healthInsuranceYen ?? 0,
      pensionInsuranceYen: master?.pensionInsuranceYen ?? 0,
      employmentInsuranceEnrolled: master?.employmentInsuranceEnrolled ?? false,
      residentTaxYen: master?.residentTaxYen ?? 0,
      dependents: master?.dependents ?? 0,
    });

    return {
      employeeId: employee.id,
      employeeName: employee.fullName,
      employmentType,
      source: "live",
      ...calc,
    };
  });
}

