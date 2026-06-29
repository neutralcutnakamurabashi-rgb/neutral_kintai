import { NextResponse } from "next/server";

import { updateEmployeeProfile } from "@/lib/admin/employee-profile";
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
  const body = (await request.json()) as Parameters<
    typeof updateEmployeeProfile
  >[2];
  const result = await updateEmployeeProfile(session, id, body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ message: "個人情報を更新しました" });
}
