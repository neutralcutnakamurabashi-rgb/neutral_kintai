import { NextResponse } from "next/server";

import {
  deletePaidLeaveGrant,
  deletePaidLeaveUsage,
} from "@/lib/admin/paid-leave-service";
import { getSession } from "@/lib/auth/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  const session = await getSession();
  if (!session || session.role === "EMPLOYEE") {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const { id } = await context.params;

  if (kind === "grant") {
    const result = await deletePaidLeaveGrant(session, id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  }

  if (kind === "usage") {
    const result = await deletePaidLeaveUsage(session, id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "種別が正しくありません" }, { status: 400 });
}
