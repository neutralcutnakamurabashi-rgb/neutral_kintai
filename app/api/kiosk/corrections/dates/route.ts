import { NextResponse } from "next/server";

import { getKioskCorrectionEligibleDates } from "@/lib/corrections/service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
    };

    const result = await getKioskCorrectionEligibleDates({
      employeeId: body.employeeId ?? "",
      pin: body.pin ?? "",
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ dates: result.dates });
  } catch {
    return NextResponse.json(
      { error: "対象日の取得に失敗しました" },
      { status: 500 },
    );
  }
}
