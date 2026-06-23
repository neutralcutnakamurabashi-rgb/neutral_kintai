import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { closeMonthlyPeriod } from "@/lib/monthly/close";

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  if (session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }

  const result = await closeMonthlyPeriod(session);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: result.message,
    gasSynced: result.gasSynced,
    gasStatus: result.gasStatus,
    gasDetail: result.gasDetail,
  });
}
