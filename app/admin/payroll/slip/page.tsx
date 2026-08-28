import { notFound } from "next/navigation";

import {
  getClosingPeriod,
  getClosingPeriodById,
  requireAdminSession,
} from "@/lib/admin/context";
import { PayrollSlipPrint } from "@/components/admin/payroll-slip-print";
import { getPayrollRows } from "@/lib/payroll/queries";

export default async function PayrollSlipPage({
  searchParams,
}: {
  searchParams: Promise<{
    periodId?: string;
    employeeId?: string;
    print?: string;
  }>;
}) {
  const session = await requireAdminSession();
  const params = await searchParams;
  const requested = params.periodId
    ? await getClosingPeriodById(params.periodId)
    : null;
  const period = requested ?? (await getClosingPeriod());

  if (!period.id || !params.employeeId) {
    notFound();
  }

  const rows = await getPayrollRows(session, period);
  const row = rows.find((item) => item.employeeId === params.employeeId);
  if (!row) {
    notFound();
  }

  return (
    <PayrollSlipPrint
      row={row}
      periodLabel={period.label}
      backHref={`/admin/payroll?periodId=${period.id}`}
      autoPrint={params.print === "1"}
    />
  );
}
