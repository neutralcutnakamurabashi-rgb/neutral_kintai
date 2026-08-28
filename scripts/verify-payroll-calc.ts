import assert from "node:assert/strict";

import { calculatePayroll } from "../lib/payroll/calculate";
import {
  payrollSlipDeductionTotal,
  payrollSlipPaymentTotal,
} from "../lib/payroll/slip";
import { withholdingTaxReiwa8 } from "../lib/payroll/withholding-tax";

// 国税庁 電算機特例の計算例
assert.equal(withholdingTaxReiwa8(175_000, 2), 210);
assert.equal(withholdingTaxReiwa8(446_000, 8), 940);
assert.equal(withholdingTaxReiwa8(0, 0), 0);

// GASと同じ組み立て（矢島想定: 時給1880 × 153.5h、残業なし、保険なし）
const yajima = calculatePayroll({
  employmentType: "hourly",
  monthlySalary: 0,
  hourlyRate: 1880,
  overtimeRate: 2350,
  regularHours: 153.5,
  overtimeHours: 0,
  workingDays: 21,
  allowanceYen: 0,
  commissionYen: 0,
  commuteYen: 0,
  absenceDeductionYen: 0,
  healthInsuranceYen: 0,
  pensionInsuranceYen: 0,
  employmentInsuranceEnrolled: false,
  residentTaxYen: 0,
  dependents: 0,
});
assert.equal(yajima.basePayYen, 288_580);
assert.equal(yajima.overtimePayYen, 0);
assert.equal(yajima.employmentInsuranceYen, 0);
assert.equal(yajima.grossPayYen, 288_580);
assert.ok(yajima.incomeTaxYen > 0);
assert.equal(yajima.netPayYen, yajima.grossPayYen - yajima.incomeTaxYen);

const withIns = calculatePayroll({
  ...{
    employmentType: "hourly" as const,
    monthlySalary: 0,
    hourlyRate: 1880,
    overtimeRate: 2350,
    regularHours: 153.5,
    overtimeHours: 0,
    workingDays: 21,
    allowanceYen: 0,
    commissionYen: 0,
    commuteYen: 5000,
    absenceDeductionYen: 0,
    healthInsuranceYen: 0,
    pensionInsuranceYen: 0,
    employmentInsuranceEnrolled: true,
    residentTaxYen: 0,
    dependents: 0,
  },
});
assert.equal(withIns.employmentInsuranceYen, Math.floor((288_580 + 5000) * 0.005));
assert.equal(
  withIns.netPayYen,
  withIns.grossPayYen + 5000 - withIns.employmentInsuranceYen - withIns.incomeTaxYen,
);

const withAbsence = calculatePayroll({
  employmentType: "hourly",
  monthlySalary: 0,
  hourlyRate: 1880,
  overtimeRate: 2350,
  regularHours: 153.5,
  overtimeHours: 0,
  workingDays: 21,
  allowanceYen: 1000,
  commissionYen: 0,
  commuteYen: 3200,
  absenceDeductionYen: 5000,
  healthInsuranceYen: 0,
  pensionInsuranceYen: 0,
  employmentInsuranceEnrolled: true,
  residentTaxYen: 0,
  dependents: 0,
});
assert.equal(
  withAbsence.netPayYen,
  payrollSlipPaymentTotal(withAbsence) - payrollSlipDeductionTotal(withAbsence),
);

console.log("payroll calc ok", {
  yajimaBase: yajima.basePayYen,
  yajimaTax: yajima.incomeTaxYen,
  yajimaNet: yajima.netPayYen,
  empIns: withIns.employmentInsuranceYen,
});
