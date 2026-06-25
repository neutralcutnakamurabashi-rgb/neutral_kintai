import { NextResponse } from "next/server";

import { getAttendanceDayDetail } from "@/lib/admin/attendance-day-service";
import { getSession } from "@/lib/auth/session";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const employeeId = searchParams.get("employeeId")?.trim();
  const workDate = searchParams.get("workDate")?.trim();

  if (!employeeId || !workDate) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  const result = await getAttendanceDayDetail(session, employeeId, workDate);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ detail: result.detail });
}
