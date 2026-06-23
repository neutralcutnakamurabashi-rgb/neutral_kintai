import { NextResponse } from "next/server";

import { setGasSpreadsheetForPeriod } from "@/lib/monthly/spreadsheet-service";
import { getSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as {
    monthlyCloseId?: string;
    spreadsheetUrl?: string;
  };

  if (!body.monthlyCloseId || !body.spreadsheetUrl) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  const result = await setGasSpreadsheetForPeriod(
    session,
    body.monthlyCloseId,
    body.spreadsheetUrl,
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: "給与シート URL を登録しました",
    spreadsheetId: result.spreadsheetId,
  });
}
