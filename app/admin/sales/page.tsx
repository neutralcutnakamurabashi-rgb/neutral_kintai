import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getSalesManagementOverview } from "@/lib/admin/sales-service";
import { SalesClient } from "@/components/admin/sales-client";
import { buildSalesSheetTabName } from "@/lib/sales/tab-name";

export default async function SalesPage() {
  const session = await requireAdminSession();

  const [period, overview] = await Promise.all([
    getClosingPeriod(),
    getSalesManagementOverview(),
  ]);

  return (
    <SalesClient
      periodLabel={period.label}
      periodStart={overview.periodStart}
      periodEnd={overview.periodEnd}
      tabName={buildSalesSheetTabName(period.startDate)}
      rows={overview.rows}
      isOwner={session.role === "OWNER"}
    />
  );
}
