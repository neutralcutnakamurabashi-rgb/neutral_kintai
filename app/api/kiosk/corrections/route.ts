import { NextResponse } from "next/server";

import type { CorrectionField, CorrectionReasonId } from "@/lib/corrections";
import { submitKioskCorrection } from "@/lib/corrections/service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
      storeId?: string;
      workDateKey?: string;
      field?: CorrectionField;
      afterMinutes?: number;
      reason?: CorrectionReasonId;
    };

    const result = await submitKioskCorrection({
      employeeId: body.employeeId ?? "",
      pin: body.pin ?? "",
      storeId: body.storeId ?? "",
      workDateKey: body.workDateKey,
      field: body.field as CorrectionField,
      afterMinutes: body.afterMinutes ?? 0,
      reason: body.reason as CorrectionReasonId,
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "申請の送信に失敗しました" },
      { status: 500 },
    );
  }
}
