import { CorrectionsClient } from "@/components/admin/corrections-client";
import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { listCorrectionsForAdmin } from "@/lib/corrections/service";

export default async function CorrectionsPage() {
  const session = await requireAdminSession();
  const [period, { pending, done }] = await Promise.all([
    getClosingPeriod(),
    listCorrectionsForAdmin(session),
  ]);

  return (
    <CorrectionsClient
      initialPending={pending}
      initialDone={done}
      periodLabel={period.label}
    />
  );
}
