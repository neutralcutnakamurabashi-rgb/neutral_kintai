import { NextResponse } from "next/server";

import {
  createPaidLeaveGrant,
  createPaidLeaveSelfUsage,
  createPaidLeaveUsage,
  getPaidLeaveOverview,
} from "@/lib/admin/paid-leave-service";
import { getSession } from "@/lib/auth/session";

export async function GET() {
  const session = await getSession();
  if (!session || session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const overview = await getPaidLeaveOverview(session);
  return NextResponse.json({ overview });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as {
    type?: "grant" | "usage";
    employeeId?: string;
    date?: string;
    days?: number;
    note?: string | null;
  };

  if (!body.type || !body.employeeId || !body.date || body.days == null) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  if (body.type === "grant") {
    const result = await createPaidLeaveGrant(session, {
      employeeId: body.employeeId,
      grantDate: body.date,
      days: body.days,
      note: body.note,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  }

  if (body.type === "usage") {
    const result =
      session.role === "OWNER"
        ? await createPaidLeaveUsage(session, {
            employeeId: body.employeeId,
            leaveDate: body.date,
            days: body.days,
            note: body.note,
          })
        : await createPaidLeaveSelfUsage(session, {
            employeeId: body.employeeId,
            leaveDate: body.date,
            days: body.days,
            note: body.note,
          });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "種別が正しくありません" }, { status: 400 });
}
