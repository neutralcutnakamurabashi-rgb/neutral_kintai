import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { getSheetsClient, hasSheetsCredentials } from "@/lib/sheets/client";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "OWNER") {
    return NextResponse.json({ error: "オーナーのみ確認できます" }, { status: 403 });
  }

  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || null;

  if (!spreadsheetId) {
    return NextResponse.json({ spreadsheetId: null, configured: false });
  }

  if (!hasSheetsCredentials()) {
    return NextResponse.json({ spreadsheetId, credentialsConfigured: false });
  }

  try {
    const sheets = getSheetsClient();
    const meta = await sheets.spreadsheets.get({
      spreadsheetId,
      fields: "properties.title,sheets.properties.title",
    });

    return NextResponse.json({
      spreadsheetId,
      title: meta.data.properties?.title ?? null,
      tabs: meta.data.sheets?.map((s) => s.properties?.title) ?? [],
    });
  } catch (error) {
    return NextResponse.json({
      spreadsheetId,
      error: error instanceof Error ? error.message : "取得に失敗しました",
    });
  }
}
