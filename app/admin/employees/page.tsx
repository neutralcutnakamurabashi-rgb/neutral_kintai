import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getAdminEmployees, getAdminStores } from "@/lib/admin/queries";
import { EmployeesClient } from "@/components/admin/employees-client";

export default async function EmployeesPage() {
  const session = await requireAdminSession();
  const [period, employees, stores] = await Promise.all([
    getClosingPeriod(),
    getAdminEmployees(session),
    getAdminStores(session),
  ]);

  return (
    <EmployeesClient
      employees={employees}
      stores={stores}
      periodLabel={period.label}
      isOwner={session.role === "OWNER"}
    />
  );
}
