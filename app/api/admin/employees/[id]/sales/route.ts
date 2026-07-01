import { NextResponse } from "next/server";

import { upsertAdminDailySales } from "@/lib/admin/sales-service";
import { getSession } from "@/lib/auth/session";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    workDate?: string;
    amount?: number;
    customerCount?: number;
  };

  if (!body.workDate || body.amount == null || body.customerCount == null) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  const result = await upsertAdminDailySales(session, id, {
    workDate: body.workDate,
    amount: body.amount,
    customerCount: body.customerCount,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: result.deleted ? "売上を削除しました" : "売上を更新しました",
    deleted: result.deleted,
    sheetSynced: result.sheetSynced,
    sheetNote: result.sheetNote,
  });
}
