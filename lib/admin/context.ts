import type { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";

import type { SessionUser } from "@/lib/auth/types";
import { getSession } from "@/lib/auth/session";
import { formatJstDateKey } from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

export type ClosingPeriod = {
  id: string | null;
  label: string;
  start: string;
  end: string;
  status: "open" | "closed";
  startDate: Date;
  endDate: Date;
  gasSpreadsheetId: string | null;
};

export async function requireAdminSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session || session.role === "EMPLOYEE") {
    redirect("/admin/login");
  }
  return session;
}

export async function getClosingPeriod(): Promise<ClosingPeriod> {
  const period =
    (await prisma.monthlyClose.findFirst({
      where: { status: "OPEN" },
      orderBy: { startDate: "desc" },
    })) ??
    (await prisma.monthlyClose.findFirst({
      orderBy: { endDate: "desc" },
    }));

  if (!period) {
    const today = new Date();
    const key = formatJstDateKey(today);
    return {
      id: null,
      label: "未設定",
      start: key,
      end: key,
      status: "open",
      startDate: today,
      endDate: today,
      gasSpreadsheetId: null,
    };
  }

  return {
    id: period.id,
    label: period.periodLabel,
    start: formatJstDateKey(period.startDate),
    end: formatJstDateKey(period.endDate),
    status: period.status === "CLOSED" ? "closed" : "open",
    startDate: period.startDate,
    endDate: period.endDate,
    gasSpreadsheetId: period.gasSpreadsheetId,
  };
}

export function employeeWhereForSession(
  session: SessionUser,
): Prisma.EmployeeWhereInput {
  if (session.role === "OWNER") {
    return { isActive: true };
  }
  if (session.role === "MANAGER" && session.storeId) {
    return { isActive: true, homeStoreId: session.storeId };
  }
  return { id: "__none__" };
}

export function storeWhereForSession(
  session: SessionUser,
): Prisma.StoreWhereInput {
  if (session.role === "OWNER") return {};
  if (session.role === "MANAGER" && session.storeId) {
    return { id: session.storeId };
  }
  return { id: "__none__" };
}

export function correctionWhereForSession(
  session: SessionUser,
): Prisma.CorrectionWhereInput {
  if (session.role === "OWNER") return {};
  if (session.role === "MANAGER" && session.storeId) {
    return { storeId: session.storeId };
  }
  return { id: "__none__" };
}

export function* eachDateKeyInPeriod(
  startDate: Date,
  endDate: Date,
): Generator<string> {
  let current = new Date(startDate);
  const end = new Date(endDate);

  while (current <= end) {
    yield formatJstDateKey(current);
    current = new Date(current.getTime() + 86_400_000);
  }
}

export function formatTodayLabel(): string {
  return new Date().toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}
