import { withholdingTaxReiwa8 } from "@/lib/payroll/withholding-tax";

/** GAS と同じ雇用保険料率（一般の事業・労働者負担） */
export const EMPLOYMENT_INS_RATE = 0.005;

export type PayrollCalcInput = {
  employmentType: "hourly" | "monthly";
  monthlySalary: number;
  hourlyRate: number;
  overtimeRate: number;
  regularHours: number;
  overtimeHours: number;
  workingDays: number;
  allowanceYen: number;
  commissionYen: number;
  commuteYen: number;
  absenceDeductionYen: number;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  employmentInsuranceEnrolled: boolean;
  residentTaxYen: number;
  dependents: number;
};

export type PayrollCalcResult = {
  regularHours: number;
  overtimeHours: number;
  workingDays: number;
  basePayYen: number;
  overtimePayYen: number;
  allowanceYen: number;
  commissionYen: number;
  commuteYen: number;
  absenceDeductionYen: number;
  grossPayYen: number;
  employmentInsuranceYen: number;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  residentTaxYen: number;
  incomeTaxYen: number;
  deductionTotalYen: number;
  netPayYen: number;
};

function yen(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.trunc(value);
}

/**
 * GAS `calculateAndWrite` と同じ支給・控除の組み立て。
 * 所得税だけ、シートの税額表引きではなく令和8年分の電算機計算に置き換える。
 */
export function calculatePayroll(input: PayrollCalcInput): PayrollCalcResult {
  const regularHours = Number.isFinite(input.regularHours) ? input.regularHours : 0;
  const overtimeHours = Number.isFinite(input.overtimeHours)
    ? input.overtimeHours
    : 0;
  const workingDays = yen(input.workingDays);
  const allowanceYen = yen(input.allowanceYen);
  const commissionYen = yen(input.commissionYen);
  const commuteYen = yen(input.commuteYen);
  const absenceDeductionYen = yen(input.absenceDeductionYen);
  const healthInsuranceYen = yen(input.healthInsuranceYen);
  const pensionInsuranceYen = yen(input.pensionInsuranceYen);
  const residentTaxYen = yen(input.residentTaxYen);

  const basePayYen =
    input.employmentType === "monthly"
      ? yen(input.monthlySalary)
      : Math.round(input.hourlyRate * regularHours);
  const overtimePayYen = Math.round(input.overtimeRate * overtimeHours);

  const grossPayYen =
    basePayYen + overtimePayYen + allowanceYen + commissionYen - absenceDeductionYen;

  const employmentInsuranceYen = input.employmentInsuranceEnrolled
    ? Math.floor((grossPayYen + commuteYen) * EMPLOYMENT_INS_RATE)
    : 0;

  const deductionTotalYen =
    employmentInsuranceYen +
    healthInsuranceYen +
    pensionInsuranceYen +
    residentTaxYen;

  const taxableIncome =
    basePayYen - absenceDeductionYen + overtimePayYen + allowanceYen + commissionYen;
  const socialInsuranceYen =
    employmentInsuranceYen + healthInsuranceYen + pensionInsuranceYen;
  const taxBase = Math.max(0, taxableIncome - socialInsuranceYen);
  const incomeTaxYen = withholdingTaxReiwa8(taxBase, input.dependents);

  const netPayYen = grossPayYen + commuteYen - deductionTotalYen - incomeTaxYen;

  return {
    regularHours,
    overtimeHours,
    workingDays,
    basePayYen,
    overtimePayYen,
    allowanceYen,
    commissionYen,
    commuteYen,
    absenceDeductionYen,
    grossPayYen,
    employmentInsuranceYen,
    healthInsuranceYen,
    pensionInsuranceYen,
    residentTaxYen,
    incomeTaxYen,
    deductionTotalYen,
    netPayYen,
  };
}
