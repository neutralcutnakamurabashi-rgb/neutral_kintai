import { NextResponse } from "next/server";

import { getPaidLeaveDetail } from "@/lib/admin/paid-leave-service";
import { getSession } from "@/lib/auth/session";

type RouteContext = {
  params: Promise<{ employeeId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const session = await getSession();
  if (!session || session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { employeeId } = await context.params;
  const result = await getPaidLeaveDetail(session, employeeId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ detail: result.detail });
}
