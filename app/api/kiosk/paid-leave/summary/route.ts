import { NextResponse } from "next/server";

import { getKioskPaidLeaveSummary } from "@/lib/kiosk/paid-leave-service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
    };

    const result = await getKioskPaidLeaveSummary({
      employeeId: body.employeeId ?? "",
      pin: body.pin ?? "",
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.summary);
  } catch {
    return NextResponse.json(
      { error: "有給情報の取得に失敗しました" },
      { status: 500 },
    );
  }
}
