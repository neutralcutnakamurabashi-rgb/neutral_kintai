import { NextResponse } from "next/server";

import { getKioskTodayLog } from "@/lib/kiosk/today-log";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
      storeId?: string;
    };

    const result = await getKioskTodayLog(
      body.employeeId?.trim() ?? "",
      body.pin ?? "",
      body.storeId?.trim() ?? "",
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.log);
  } catch {
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}
