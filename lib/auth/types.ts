import type { UserRole } from "@prisma/client";

export type SessionUser = {
  userId: string;
  email: string;
  role: UserRole;
  storeId: string | null;
  displayName: string;
};

export type SessionPayload = SessionUser & {
  exp: number;
};
