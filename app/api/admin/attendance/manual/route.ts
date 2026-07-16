import { NextResponse } from "next/server";

import {
  createManualAttendance,
  deleteManualAttendance,
} from "@/lib/admin/manual-attendance-service";
import { getSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as Parameters<
    typeof createManualAttendance
  >[1];

  const result = await createManualAttendance(session, body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: result.message,
    workHours: result.workHours,
    actualDecimal: result.actualDecimal,
  });
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as Parameters<
    typeof deleteManualAttendance
  >[1];

  const result = await deleteManualAttendance(session, body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ message: result.message });
}
