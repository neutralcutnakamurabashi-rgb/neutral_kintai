import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { resyncGasForClosedPeriod } from "@/lib/monthly/gas-sync";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  if (session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    monthlyCloseId?: string;
  };

  const result = await resyncGasForClosedPeriod(session, body.monthlyCloseId);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: result.message,
    gasDetail: result.gasDetail,
  });
}
