import { redirect } from "next/navigation";

import {
  getClosingPeriod,
  requireAdminSession,
} from "@/lib/admin/context";
import { listManagerPermissionRows } from "@/lib/admin/permissions-service";
import { PermissionsClient } from "@/components/admin/permissions-client";

export default async function PermissionsPage() {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") {
    redirect("/admin");
  }

  const [period, managers] = await Promise.all([
    getClosingPeriod(),
    listManagerPermissionRows(),
  ]);

  return (
    <PermissionsClient managers={managers} periodLabel={period.label} />
  );
}
