import { NextResponse } from "next/server";

import { requireAdminSession } from "@/lib/admin/context";
import { OWNER_DASHBOARD_URL } from "@/lib/report/owner-dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireAdminSession();
  return NextResponse.redirect(OWNER_DASHBOARD_URL);
}
