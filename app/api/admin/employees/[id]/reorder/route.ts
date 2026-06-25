import { NextResponse } from "next/server";

import { reorderEmployee } from "@/lib/admin/employees-service";
import { getSession } from "@/lib/auth/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as { direction?: "up" | "down" };

  if (body.direction !== "up" && body.direction !== "down") {
    return NextResponse.json({ error: "direction が不正です" }, { status: 400 });
  }

  const result = await reorderEmployee(session, id, body.direction);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ message: "表示順を変更しました" });
}
