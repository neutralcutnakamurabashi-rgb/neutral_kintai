import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getAdminStores } from "@/lib/admin/queries";
import { StoresClient } from "@/components/admin/stores-client";

export default async function StoresPage() {
  const session = await requireAdminSession();
  const [period, stores] = await Promise.all([
    getClosingPeriod(),
    getAdminStores(session),
  ]);

  return (
    <StoresClient
      stores={stores}
      periodLabel={period.label}
      isOwner={session.role === "OWNER"}
    />
  );
}
