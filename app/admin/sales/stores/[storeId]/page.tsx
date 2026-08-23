import { notFound } from "next/navigation";

import { StoreSalesDetailClient } from "@/components/admin/store-sales-detail-client";
import { requireAdminSession } from "@/lib/admin/context";
import { getStoreMonthSales } from "@/lib/sales/store-daily";
import { getServiceAccountEmail } from "@/lib/sheets/client";
import {
  formatJstDateKey,
  formatYearMonth,
  resolveYearMonth,
  shiftYearMonth,
} from "@/lib/time/dates";

export default async function StoreSalesDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeId: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await requireAdminSession();

  const { storeId } = await params;
  const { month } = await searchParams;

  const currentYearMonth = formatYearMonth(formatJstDateKey(new Date()));
  const yearMonth = resolveYearMonth(month, currentYearMonth);
  const detail = await getStoreMonthSales(storeId, yearMonth);

  if (!detail) {
    notFound();
  }

  const prevMonth = shiftYearMonth(yearMonth, -1);
  const nextMonth = shiftYearMonth(yearMonth, 1);

  return (
    <StoreSalesDetailClient
      detail={detail}
      serviceAccountEmail={getServiceAccountEmail()}
      prevHref={`/admin/sales/stores/${storeId}?month=${prevMonth}`}
      nextHref={
        yearMonth >= currentYearMonth
          ? null
          : `/admin/sales/stores/${storeId}?month=${nextMonth}`
      }
      isOwner={session.role === "OWNER"}
    />
  );
}
