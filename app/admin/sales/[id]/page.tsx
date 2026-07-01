import { notFound, redirect } from "next/navigation";

import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getSalesManagementDetail } from "@/lib/admin/sales-service";
import { SalesDetailClient } from "@/components/admin/sales-detail-client";

export default async function SalesDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") {
    redirect("/admin");
  }

  const { id } = await params;
  const [period, employee] = await Promise.all([
    getClosingPeriod(),
    getSalesManagementDetail(id),
  ]);

  if (!employee) {
    notFound();
  }

  return <SalesDetailClient employee={employee} periodLabel={period.label} />;
}
