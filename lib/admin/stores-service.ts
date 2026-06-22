import type { SessionUser } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";

export type StoreInput = {
  id?: string;
  name: string;
  shortName: string;
  tabletLabel?: string | null;
};

function validateStoreId(id: string): string | null {
  if (!/^[a-z0-9_-]+$/.test(id)) {
    return "店舗IDは半角英小文字・数字・_- のみ使用できます";
  }
  return null;
}

export async function createStore(
  reviewer: SessionUser,
  input: StoreInput,
): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "店舗の追加はオーナーのみ実行できます", status: 403 };
  }

  const id = input.id?.trim();
  if (!id) {
    return { ok: false, error: "店舗IDを入力してください", status: 400 };
  }

  const idError = validateStoreId(id);
  if (idError) return { ok: false, error: idError, status: 400 };

  const existing = await prisma.store.findUnique({ where: { id } });
  if (existing) {
    return { ok: false, error: "同じ店舗IDがすでに存在します", status: 409 };
  }

  const store = await prisma.store.create({
    data: {
      id,
      name: input.name.trim(),
      shortName: input.shortName.trim(),
      tabletLabel: input.tabletLabel?.trim() || null,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "STORE_CREATED",
      target: store.name,
    },
  });

  return { ok: true, id: store.id };
}

export async function updateStore(
  reviewer: SessionUser,
  storeId: string,
  input: Omit<StoreInput, "id">,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "店舗の編集はオーナーのみ実行できます", status: 403 };
  }

  const existing = await prisma.store.findUnique({ where: { id: storeId } });
  if (!existing) {
    return { ok: false, error: "店舗が見つかりません", status: 404 };
  }

  await prisma.store.update({
    where: { id: storeId },
    data: {
      name: input.name.trim(),
      shortName: input.shortName.trim(),
      tabletLabel: input.tabletLabel?.trim() || null,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "STORE_UPDATED",
      target: input.name.trim(),
    },
  });

  return { ok: true };
}
