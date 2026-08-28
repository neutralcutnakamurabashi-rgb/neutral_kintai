import type { SessionUser } from "@/lib/auth/types";
import {
  ADMIN_PERMISSION_META,
  defaultAdminPermissions,
  isAdminPermissionKey,
  type AdminPermission,
  type AdminPermissionMap,
} from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";

export type ManagerPermissionRow = {
  userId: string;
  displayName: string;
  email: string;
  storeName: string | null;
  permissions: AdminPermissionMap;
};

export async function listManagerPermissionRows(): Promise<
  ManagerPermissionRow[]
> {
  const users = await prisma.user.findMany({
    where: { role: "MANAGER" },
    select: {
      id: true,
      email: true,
      employee: { select: { fullName: true, name: true } },
      store: { select: { name: true } },
      permissionOverrides: { select: { key: true, enabled: true } },
    },
    orderBy: { email: "asc" },
  });

  return users.map((user) => {
    const permissions = defaultAdminPermissions("MANAGER");
    for (const override of user.permissionOverrides) {
      if (isAdminPermissionKey(override.key)) {
        permissions[override.key] = override.enabled;
      }
    }

    return {
      userId: user.id,
      displayName:
        user.employee?.fullName ?? user.employee?.name ?? user.email,
      email: user.email,
      storeName: user.store?.name ?? null,
      permissions,
    };
  });
}

export async function setManagerPermission(
  reviewer: SessionUser,
  userId: string,
  key: AdminPermission,
  enabled: boolean,
): Promise<
  | { ok: true; permissions: AdminPermissionMap }
  | { ok: false; error: string; status: number }
> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "権限の変更はオーナーのみ実行できます",
      status: 403,
    };
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      email: true,
      employee: { select: { fullName: true, name: true } },
    },
  });

  if (!target || target.role !== "MANAGER") {
    return { ok: false, error: "店長が見つかりません", status: 404 };
  }

  await prisma.userPermissionOverride.upsert({
    where: { userId_key: { userId, key } },
    create: { userId, key, enabled },
    update: { enabled },
  });

  const label =
    ADMIN_PERMISSION_META.find((item) => item.key === key)?.label ?? key;
  const displayName =
    target.employee?.fullName ?? target.employee?.name ?? target.email;

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "PERMISSION_UPDATED",
      target: displayName,
      detail: `${label}を${enabled ? "オン" : "オフ"}`,
    },
  });

  const rows = await listManagerPermissionRows();
  const updated = rows.find((row) => row.userId === userId);
  return {
    ok: true,
    permissions: updated?.permissions ?? defaultAdminPermissions("MANAGER"),
  };
}
