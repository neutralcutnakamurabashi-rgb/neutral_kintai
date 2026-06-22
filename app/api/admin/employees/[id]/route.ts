import { NextResponse } from "next/server";

import { updateEmployee } from "@/lib/admin/employees-service";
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
  const body = (await request.json()) as Parameters<typeof updateEmployee>[2];
  const result = await updateEmployee(session, id, body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ message: "従業員情報を更新しました" });
}
