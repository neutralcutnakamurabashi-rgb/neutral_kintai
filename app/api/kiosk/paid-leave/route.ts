import { NextResponse } from "next/server";

import { submitKioskPaidLeaveUsage } from "@/lib/kiosk/paid-leave-service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
      leaveDateKey?: string;
      days?: number;
      note?: string | null;
    };

    const result = await submitKioskPaidLeaveUsage({
      employeeId: body.employeeId ?? "",
      pin: body.pin ?? "",
      leaveDateKey: body.leaveDateKey ?? "",
      days: body.days ?? 0,
      note: body.note,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      message: result.message,
      balanceDays: result.balanceDays,
      warning: result.warning,
    });
  } catch {
    return NextResponse.json(
      { error: "有給の登録に失敗しました" },
      { status: 500 },
    );
  }
}
