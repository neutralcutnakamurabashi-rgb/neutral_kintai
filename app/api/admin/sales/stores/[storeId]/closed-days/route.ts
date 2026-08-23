import { NextResponse } from "next/server";

import { setStoreClosedDay } from "@/lib/sales/store-closed-days";
import { getSession } from "@/lib/auth/session";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ storeId: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { storeId } = await context.params;
  const body = (await request.json()) as {
    dateKey?: string;
    isClosed?: boolean;
  };

  if (!body.dateKey || typeof body.isClosed !== "boolean") {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  const result = await setStoreClosedDay(
    session,
    storeId,
    body.dateKey,
    body.isClosed,
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: result.isOverride
      ? result.isClosed
        ? "定休に変更しました"
        : "営業に変更しました"
      : "基本の定休日に戻しました",
    isClosed: result.isClosed,
    isOverride: result.isOverride,
  });
}
