import { notFound } from "next/navigation";

import {
  requireAdminSession,
} from "@/lib/admin/context";
import { getSalesManagementDetail } from "@/lib/admin/sales-service";
import { SalesDetailClient } from "@/components/admin/sales-detail-client";
import { getCurrentPayrollPeriod } from "@/lib/monthly/period";

export default async function SalesDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdminSession();

  const { id } = await params;
  const [period, employee] = await Promise.all([
    Promise.resolve(getCurrentPayrollPeriod()),
    getSalesManagementDetail(id),
  ]);

  if (!employee) {
    notFound();
  }

  return (
    <SalesDetailClient
      employee={employee}
      periodLabel={period.label}
      isOwner={session.role === "OWNER"}
    />
  );
}
