import { NextResponse } from "next/server";

import { patchActiveAttendance } from "@/lib/admin/attendance-day-service";
import { getSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as {
    employeeId?: string;
    workDate?: string;
    storeId?: string;
    clockIn?: string;
  };

  if (!body.employeeId || !body.workDate || !body.storeId || !body.clockIn) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  const result = await patchActiveAttendance(session, {
    employeeId: body.employeeId,
    workDate: body.workDate,
    storeId: body.storeId,
    clockIn: body.clockIn,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ message: result.message });
}
