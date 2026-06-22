import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { listCorrectionsForAdmin } from "@/lib/corrections/service";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  if (session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }

  const data = await listCorrectionsForAdmin(session);
  return NextResponse.json(data);
}
