import { NextResponse } from "next/server";

import { getKioskSalesSummary } from "@/lib/sales/kiosk-summary";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
    };

    const result = await getKioskSalesSummary(
      body.employeeId?.trim() ?? "",
      body.pin ?? "",
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.summary);
  } catch {
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}
