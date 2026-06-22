import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { reviewCorrection } from "@/lib/corrections/service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  if (session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as { action?: "approve" | "reject" };

  if (body.action !== "approve" && body.action !== "reject") {
    return NextResponse.json({ error: "不正な操作です" }, { status: 400 });
  }

  const result = await reviewCorrection({
    correctionId: id,
    action: body.action,
    reviewer: session,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result);
}
