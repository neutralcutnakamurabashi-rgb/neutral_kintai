import { NextResponse } from "next/server";

import { setManagerPermission } from "@/lib/admin/permissions-service";
import { isAdminPermissionKey } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    userId?: string;
    key?: string;
    enabled?: boolean;
  };

  if (!body.userId || !body.key || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }

  if (!isAdminPermissionKey(body.key)) {
    return NextResponse.json({ error: "不明な権限です" }, { status: 400 });
  }

  const result = await setManagerPermission(
    session,
    body.userId,
    body.key,
    body.enabled,
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    message: "権限を更新しました",
    permissions: result.permissions,
  });
}
