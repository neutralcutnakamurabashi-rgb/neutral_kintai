import {
  requireAdminSession,
} from "@/lib/admin/context";
import { getSalesManagementOverview } from "@/lib/admin/sales-service";
import { SalesClient } from "@/components/admin/sales-client";
import {
  getCurrentPayrollPeriod,
  getPayrollPeriodContainingDate,
  shiftPayrollPeriod,
} from "@/lib/monthly/period";
import { getStoreDailySalesOverview } from "@/lib/sales/store-daily";
import { buildSalesSheetTabName } from "@/lib/sales/tab-name";
import { getServiceAccountEmail } from "@/lib/sheets/client";
import { formatJstDateKey } from "@/lib/time/dates";

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const session = await requireAdminSession();
  const params = await searchParams;

  const currentPeriod = getCurrentPayrollPeriod();
  const period = params.period
    ? getPayrollPeriodContainingDate(params.period)
    : currentPeriod;
  const isCurrentPeriod =
    formatJstDateKey(period.startDate) ===
    formatJstDateKey(currentPeriod.startDate);

  const [overview, storeSales] = await Promise.all([
    getSalesManagementOverview(period),
    getStoreDailySalesOverview(),
  ]);

  const prevPeriod = shiftPayrollPeriod(period, -1);
  const nextPeriod = shiftPayrollPeriod(period, 1);

  return (
    <SalesClient
      periodLabel={period.label}
      periodStart={overview.periodStart}
      periodEnd={overview.periodEnd}
      periodParam={formatJstDateKey(period.startDate)}
      tabName={buildSalesSheetTabName(period.startDate)}
      rows={overview.rows}
      storeSales={storeSales}
      serviceAccountEmail={getServiceAccountEmail()}
      isOwner={session.role === "OWNER"}
      isCurrentPeriod={isCurrentPeriod}
      prevHref={`/admin/sales?period=${formatJstDateKey(prevPeriod.startDate)}`}
      nextHref={
        isCurrentPeriod
          ? null
          : `/admin/sales?period=${formatJstDateKey(nextPeriod.startDate)}`
      }
    />
  );
}
