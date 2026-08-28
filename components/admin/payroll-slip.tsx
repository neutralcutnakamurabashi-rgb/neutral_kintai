import type { PayrollRow } from "@/lib/payroll/queries";
import { formatYen } from "@/lib/payroll/format";
import {
  PAYROLL_SLIP_COMPANY_NAME,
  payrollSlipDeductionTotal,
  payrollSlipPaymentTotal,
} from "@/lib/payroll/slip";

export function PayrollSlip({
  row,
  periodLabel,
}: {
  row: PayrollRow;
  periodLabel: string;
}) {
  const paymentTotal = payrollSlipPaymentTotal(row);
  const deductionTotal = payrollSlipDeductionTotal(row);

  return (
    <div className="payroll-slip rounded-xl bg-white p-5 text-black ring-1 ring-black/10 print:rounded-none print:ring-0">
      <p className="text-center text-base font-semibold">
        {periodLabel}分 給与明細書
      </p>
      <div className="mt-3 flex items-end justify-between gap-4">
        <p className="text-sm">{row.employeeName} 殿</p>
        <p className="text-xs text-neutral-500">{PAYROLL_SLIP_COMPANY_NAME}</p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-300">
              <th className="py-1.5 text-left text-xs text-neutral-500">
                支給
              </th>
              <th className="py-1.5 text-right text-xs text-neutral-500">
                金額
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              ["基本給", row.basePayYen],
              ["時間外手当", row.overtimePayYen],
              ["各種手当", row.allowanceYen],
              ["歩合", row.commissionYen],
              ["交通費", row.commuteYen],
            ].map(([label, value]) => (
              <tr key={String(label)} className="border-b border-neutral-200">
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatYen(Number(value))}
                </td>
              </tr>
            ))}
            <tr>
              <td className="py-2 font-medium">支給合計</td>
              <td className="py-2 text-right font-medium tabular-nums">
                {formatYen(paymentTotal)}
              </td>
            </tr>
          </tbody>
        </table>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-300">
              <th className="py-1.5 text-left text-xs text-neutral-500">
                控除
              </th>
              <th className="py-1.5 text-right text-xs text-neutral-500">
                金額
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              ["雇用保険", row.employmentInsuranceYen],
              ["健康保険", row.healthInsuranceYen],
              ["厚生年金", row.pensionInsuranceYen],
              ["住民税", row.residentTaxYen],
              ["所得税", row.incomeTaxYen],
              ["欠勤等減額", row.absenceDeductionYen],
            ].map(([label, value]) => (
              <tr key={String(label)} className="border-b border-neutral-200">
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatYen(Number(value))}
                </td>
              </tr>
            ))}
            <tr>
              <td className="py-2 font-medium">控除合計</td>
              <td className="py-2 text-right font-medium tabular-nums">
                {formatYen(deductionTotal)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-lg bg-neutral-100 px-3 py-2 print:bg-neutral-100">
        <span className="text-sm font-medium">差引支給額（手取）</span>
        <span className="text-lg font-semibold tabular-nums">
          {formatYen(row.netPayYen)}
        </span>
      </div>
    </div>
  );
}
