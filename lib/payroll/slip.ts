export const PAYROLL_SLIP_COMPANY_NAME = "Neutral";

export type PayrollSlipAmounts = {
  basePayYen: number;
  overtimePayYen: number;
  allowanceYen: number;
  commissionYen: number;
  commuteYen: number;
  absenceDeductionYen: number;
  employmentInsuranceYen: number;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  residentTaxYen: number;
  incomeTaxYen: number;
  deductionTotalYen: number;
  netPayYen: number;
};

/** GAS 明細の支給側。交通費を含み、欠勤減額は含めない。 */
export function payrollSlipPaymentTotal(row: PayrollSlipAmounts): number {
  return (
    row.basePayYen +
    row.overtimePayYen +
    row.allowanceYen +
    row.commissionYen +
    row.commuteYen
  );
}

/**
 * 明細の控除合計。GAS は欠勤を出していなかった。
 * アプリは欠勤を控除側に出し、差引がサマリーの手取りと一致するようにする。
 */
export function payrollSlipDeductionTotal(row: PayrollSlipAmounts): number {
  return row.deductionTotalYen + row.incomeTaxYen + row.absenceDeductionYen;
}
