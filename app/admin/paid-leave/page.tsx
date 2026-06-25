import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getPaidLeaveOverview } from "@/lib/admin/paid-leave-service";
import { PaidLeaveClient } from "@/components/admin/paid-leave-client";

export default async function PaidLeavePage() {
  const session = await requireAdminSession();
  const [period, overview] = await Promise.all([
    getClosingPeriod(),
    getPaidLeaveOverview(session),
  ]);

  return (
    <PaidLeaveClient
      overview={overview}
      periodLabel={period.label}
      isOwner={session.role === "OWNER"}
    />
  );
}
