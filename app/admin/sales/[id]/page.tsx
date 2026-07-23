import { notFound } from "next/navigation";

import {
  requireAdminSession,
} from "@/lib/admin/context";
import { getSalesManagementDetail } from "@/lib/admin/sales-service";
import { SalesDetailClient } from "@/components/admin/sales-detail-client";
import {
  getCurrentPayrollPeriod,
  getPayrollPeriodContainingDate,
  shiftPayrollPeriod,
} from "@/lib/monthly/period";
import { formatJstDateKey } from "@/lib/time/dates";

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

  const currentPeriod = getCurrentPayrollPeriod();
  const period = periodParam
    ? getPayrollPeriodContainingDate(periodParam)
    : currentPeriod;
  const isCurrentPeriod =
    formatJstDateKey(period.startDate) ===
    formatJstDateKey(currentPeriod.startDate);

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
      isCurrentPeriod={isCurrentPeriod}
      prevHref={`/admin/sales/${id}?period=${formatJstDateKey(prevPeriod.startDate)}`}
      nextHref={
        isCurrentPeriod
          ? null
          : `/admin/sales/${id}?period=${formatJstDateKey(nextPeriod.startDate)}`
      }
    />
  );
}
