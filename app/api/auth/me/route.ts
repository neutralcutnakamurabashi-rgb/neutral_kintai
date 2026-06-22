import { NextResponse } from "next/server";

import { roleLabel } from "@/lib/auth/access";
import { getSession } from "@/lib/auth/session";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null });
  }

  return NextResponse.json({
    user: {
      userId: session.userId,
      email: session.email,
      role: session.role,
      roleLabel: roleLabel(session.role),
      storeId: session.storeId,
      displayName: session.displayName,
    },
  });
}
