import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getPaidLeaveOverview } from "@/lib/admin/paid-leave-service";
import { PaidLeaveClient } from "@/components/admin/paid-leave-client";
import { prisma } from "@/lib/prisma";
import { formatJstDateKey, shiftWorkDateKey } from "@/lib/time/dates";

export default async function PaidLeavePage() {
  const session = await requireAdminSession();
  const [period, overview, user] = await Promise.all([
    getClosingPeriod(),
    getPaidLeaveOverview(session),
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { employeeId: true },
    }),
  ]);

  const todayKey = formatJstDateKey(new Date());

  return (
    <PaidLeaveClient
      overview={overview}
      periodLabel={period.label}
      isOwner={session.role === "OWNER"}
      selfEmployeeId={user?.employeeId ?? null}
      selfUsageMinDate={shiftWorkDateKey(todayKey, -30)}
      selfUsageMaxDate={shiftWorkDateKey(todayKey, 90)}
    />
  );
}
