import {
  getClosingPeriod,
  requireAdminSession,
} from "@/lib/admin/context";
import {
  defaultSalesViewPeriod,
  getSalesManagementOverview,
  isSalesPeriodEditable,
} from "@/lib/admin/sales-service";
import { SalesClient } from "@/components/admin/sales-client";
import {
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

  const closingPeriod = await getClosingPeriod();
  const editablePeriod = defaultSalesViewPeriod(closingPeriod);
  const period = params.period
    ? getPayrollPeriodContainingDate(params.period)
    : editablePeriod;
  const canEdit =
    session.role === "OWNER" &&
    isSalesPeriodEditable(period, closingPeriod);
  const isEditablePeriod = isSalesPeriodEditable(period, closingPeriod);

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
      canEdit={canEdit}
      prevHref={`/admin/sales?period=${formatJstDateKey(prevPeriod.startDate)}`}
      nextHref={
        isEditablePeriod
          ? null
          : `/admin/sales?period=${formatJstDateKey(nextPeriod.startDate)}`
      }
    />
  );
}
