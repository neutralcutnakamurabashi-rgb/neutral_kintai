import type { UserRole } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";

export function canAccessStore(
  session: Pick<SessionUser, "role" | "storeId">,
  storeId: string,
): boolean {
  if (session.role === "OWNER") return true;
  if (session.role === "MANAGER") return session.storeId === storeId;
  return false;
}

export function getAccessibleStoreIds(
  session: Pick<SessionUser, "role" | "storeId">,
): string[] | "all" {
  if (session.role === "OWNER") return "all";
  if (session.role === "MANAGER" && session.storeId) return [session.storeId];
  return [];
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case "OWNER":
      return "オーナー";
    case "MANAGER":
      return "店長";
    default:
      return "従業員";
  }
}
