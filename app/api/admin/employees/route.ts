import { NextResponse } from "next/server";

import { createEmployee } from "@/lib/admin/employees-service";
import { getSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as Parameters<typeof createEmployee>[1];
  const result = await createEmployee(session, body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ id: result.id, message: "従業員を追加しました" });
}
