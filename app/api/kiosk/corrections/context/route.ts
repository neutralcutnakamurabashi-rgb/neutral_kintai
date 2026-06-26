import { NextResponse } from "next/server";

import { getKioskCorrectionContext } from "@/lib/corrections/service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
      storeId?: string;
      workDateKey?: string;
    };

    const result = await getKioskCorrectionContext({
      employeeId: body.employeeId ?? "",
      pin: body.pin ?? "",
      storeId: body.storeId ?? "",
      workDateKey: body.workDateKey,
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "データの取得に失敗しました" },
      { status: 500 },
    );
  }
}
