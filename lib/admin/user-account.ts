import type { Prisma, UserRole } from "@prisma/client";

import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";

type TransactionClient = Prisma.TransactionClient;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateLoginEmail(email: string): string | null {
  const normalized = normalizeLoginEmail(email);
  if (!normalized) return "ログインメールを入力してください";
  if (!EMAIL_PATTERN.test(normalized)) {
    return "メールアドレスの形式が正しくありません";
  }
  return null;
}

export function adminRoleNeedsLogin(role: UserRole): boolean {
  return role === "MANAGER" || role === "OWNER";
}

export function resolveUserStoreId(
  role: UserRole,
  homeStoreId: string,
): string | null {
  return role === "MANAGER" ? homeStoreId : null;
}

async function findEmailOwner(
  tx: TransactionClient,
  email: string,
  excludeUserId?: string,
): Promise<boolean> {
  const existing = await tx.user.findUnique({ where: { email } });
  if (!existing) return false;
  if (excludeUserId && existing.id === excludeUserId) return false;
  return true;
}

export async function syncAdminUserForEmployee(
  tx: TransactionClient,
  input: {
    employeeId: string;
    role: UserRole;
    homeStoreId: string;
    loginEmail?: string | null;
    loginPassword?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const existingUser = await tx.user.findUnique({
    where: { employeeId: input.employeeId },
  });

  if (!adminRoleNeedsLogin(input.role)) {
    if (existingUser) {
      await tx.user.delete({ where: { id: existingUser.id } });
    }
    return { ok: true };
  }

  const emailRaw = input.loginEmail?.trim();
  if (!emailRaw && !existingUser) {
    return {
      ok: false,
      error: "店長・オーナーにはログインメールが必要です",
    };
  }

  const email = emailRaw
    ? normalizeLoginEmail(emailRaw)
    : existingUser?.email;
  if (!email) {
    return { ok: false, error: "ログインメールを入力してください" };
  }

  const emailError = validateLoginEmail(email);
  if (emailError) return { ok: false, error: emailError };

  if (await findEmailOwner(tx, email, existingUser?.id)) {
    return { ok: false, error: "このメールアドレスは既に使われています" };
  }

  if (!existingUser && !input.loginPassword) {
    return { ok: false, error: "初回ログイン用のパスワードを入力してください" };
  }

  if (input.loginPassword && input.loginPassword.length < 8) {
    return { ok: false, error: "パスワードは8文字以上にしてください" };
  }

  const passwordHash = input.loginPassword
    ? await hashPassword(input.loginPassword)
    : undefined;

  const storeId = resolveUserStoreId(input.role, input.homeStoreId);

  if (existingUser) {
    await tx.user.update({
      where: { id: existingUser.id },
      data: {
        email,
        role: input.role,
        storeId,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });
    return { ok: true };
  }

  await tx.user.create({
    data: {
      email,
      passwordHash: passwordHash!,
      role: input.role,
      employeeId: input.employeeId,
      storeId,
    },
  });

  return { ok: true };
}

export async function getLoginEmailForEmployee(
  employeeId: string,
): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { employeeId },
    select: { email: true },
  });
  return user?.email ?? null;
}
