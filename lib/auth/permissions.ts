import type { AdminPermissionKey, UserRole } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";

export const ADMIN_PERMISSION_KEYS = [
  "MONTHLY_CLOSE",
  "GAS_SPREADSHEET",
  "GAS_RESYNC",
] as const satisfies readonly AdminPermissionKey[];

export type AdminPermission = (typeof ADMIN_PERMISSION_KEYS)[number];

export const ADMIN_PERMISSION_META: {
  key: AdminPermission;
  label: string;
  description: string;
}[] = [
  {
    key: "MONTHLY_CLOSE",
    label: "月次確定",
    description: "締め期間を確定し、給与シートへ書き込みます。",
  },
  {
    key: "GAS_SPREADSHEET",
    label: "給与シート URL の登録",
    description: "その月の給与スプレッドシート URL を保存します。",
  },
  {
    key: "GAS_RESYNC",
    label: "GAS再連携",
    description: "確定済みの勤怠を給与シートへ再書き込みします。",
  },
];

export type AdminPermissionMap = Record<AdminPermission, boolean>;

const ALL_ENABLED: AdminPermissionMap = {
  MONTHLY_CLOSE: true,
  GAS_SPREADSHEET: true,
  GAS_RESYNC: true,
};

const ALL_DISABLED: AdminPermissionMap = {
  MONTHLY_CLOSE: false,
  GAS_SPREADSHEET: false,
  GAS_RESYNC: false,
};

export function isAdminPermissionKey(value: string): value is AdminPermission {
  return (ADMIN_PERMISSION_KEYS as readonly string[]).includes(value);
}

export function defaultAdminPermissions(role: UserRole): AdminPermissionMap {
  if (role === "OWNER" || role === "MANAGER") return { ...ALL_ENABLED };
  return { ...ALL_DISABLED };
}

function applyOverrides(
  base: AdminPermissionMap,
  overrides: Array<{ key: AdminPermissionKey; enabled: boolean }>,
): AdminPermissionMap {
  const next = { ...base };
  for (const override of overrides) {
    if (isAdminPermissionKey(override.key)) {
      next[override.key] = override.enabled;
    }
  }
  return next;
}

export async function getAdminPermissions(
  session: Pick<SessionUser, "userId" | "role">,
): Promise<AdminPermissionMap> {
  if (session.role === "OWNER") return { ...ALL_ENABLED };
  if (session.role !== "MANAGER") return { ...ALL_DISABLED };

  const overrides = await prisma.userPermissionOverride.findMany({
    where: { userId: session.userId },
    select: { key: true, enabled: true },
  });

  return applyOverrides(defaultAdminPermissions("MANAGER"), overrides);
}

export async function hasAdminPermission(
  session: Pick<SessionUser, "userId" | "role">,
  key: AdminPermission,
): Promise<boolean> {
  const permissions = await getAdminPermissions(session);
  return permissions[key];
}

export function permissionDenied(
  action: string,
): { ok: false; error: string; status: number } {
  return {
    ok: false,
    error: `${action}の権限がありません`,
    status: 403,
  };
}
