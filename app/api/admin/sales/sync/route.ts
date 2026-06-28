import { NextResponse } from "next/server";

import { syncSalesFromSheets } from "@/lib/sales/sync-from-sheet";
import { getSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  if (session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }

  let employeeId: string | undefined;
  try {
    const text = await request.text();
    if (text.trim()) {
      const body = JSON.parse(text) as { employeeId?: string };
      employeeId = body.employeeId?.trim() || undefined;
    }
  } catch {
    employeeId = undefined;
  }

  const result = await syncSalesFromSheets(session, employeeId);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result);
}
