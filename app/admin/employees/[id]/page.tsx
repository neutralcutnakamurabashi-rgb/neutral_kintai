import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getEmployeeDetail } from "@/lib/admin/employee-profile";
import { EmployeeDetailClient } from "@/components/admin/employee-detail-client";
import { Button } from "@/components/ui/button";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") {
    redirect("/admin/employees");
  }

  const { id } = await params;
  const [period, employee] = await Promise.all([
    getClosingPeriod(),
    getEmployeeDetail(id),
  ]);

  if (!employee) {
    notFound();
  }

  return (
    <EmployeeDetailClient
      employee={employee}
      periodLabel={period.label}
      actions={
        <Link href="/admin/employees">
          <Button variant="outline" size="sm">
            一覧へ戻る
          </Button>
        </Link>
      }
    />
  );
}
