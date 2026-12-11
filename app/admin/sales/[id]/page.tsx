import { notFound } from "next/navigation";

import {
  getClosingPeriod,
  requireAdminSession,
} from "@/lib/admin/context";
import {
  defaultSalesViewPeriod,
  getSalesManagementDetail,
  isSalesPeriodEditable,
} from "@/lib/admin/sales-service";
import { SalesDetailClient } from "@/components/admin/sales-detail-client";
import {
  getPayrollPeriodContainingDate,
  shiftPayrollPeriod,
} from "@/lib/monthly/period";
import { formatJstDateKey } from "@/lib/time/dates";
import { registerSalesCutover } from "@/lib/sales/register-sales-cutover";

export default async function SalesDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const session = await requireAdminSession();

  const { id } = await params;
  const { period: periodParam } = await searchParams;

  const closingPeriod = await getClosingPeriod();
  const editablePeriod = defaultSalesViewPeriod(closingPeriod);
  const period = periodParam
    ? getPayrollPeriodContainingDate(periodParam)
    : editablePeriod;
  const canEdit =
    session.role === "OWNER" &&
    isSalesPeriodEditable(period, closingPeriod);
  const isEditablePeriod = isSalesPeriodEditable(period, closingPeriod);

  const employee = await getSalesManagementDetail(id, period);

  if (!employee) {
    notFound();
  }

  const prevPeriod = shiftPayrollPeriod(period, -1);
  const nextPeriod = shiftPayrollPeriod(period, 1);

  return (
    <SalesDetailClient
      employee={employee}
      periodLabel={period.label}
      isOwner={session.role === "OWNER"}
      canEdit={canEdit}
      registerCutover={registerSalesCutover()}
      prevHref={`/admin/sales/${id}?period=${formatJstDateKey(prevPeriod.startDate)}`}
      nextHref={
        isEditablePeriod
          ? null
          : `/admin/sales/${id}?period=${formatJstDateKey(nextPeriod.startDate)}`
      }
    />
  );
}
