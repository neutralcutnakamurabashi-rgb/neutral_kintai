import { NextResponse } from "next/server";

import { submitKioskDailySales } from "@/lib/sales/kiosk-service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
      amount?: number;
      customerCount?: number;
      workDateKey?: string;
      storeId?: string;
    };

    const result = await submitKioskDailySales({
      employeeId: body.employeeId?.trim() ?? "",
      pin: body.pin ?? "",
      amount: Number(body.amount),
      customerCount: Number(body.customerCount),
      workDateKey: body.workDateKey,
      storeId: body.storeId,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ok: true,
      message: result.message,
      sales: result.sales,
      sheetSynced: result.sheetSynced,
      sheetNote: result.sheetNote,
    });
  } catch {
    return NextResponse.json({ error: "保存に失敗しました" }, { status: 500 });
  }
}
