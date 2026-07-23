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

export type ClosingPeriodNavItem = {
  id: string;
  label: string;
};

/**
 * PL用出力（締め期間タブ）で前後の期間へ移動するための一覧。
 * startDate昇順なので配列の末尾が常に現在の締め期間（getClosingPeriodと同じ）。
 */
export async function listClosingPeriodsForNav(): Promise<
  ClosingPeriodNavItem[]
> {
  const periods = await prisma.monthlyClose.findMany({
    orderBy: { startDate: "asc" },
    select: { id: true, periodLabel: true },
  });

  return periods.map((period) => ({ id: period.id, label: period.periodLabel }));
}

export async function getClosingPeriodById(
  id: string,
): Promise<ClosingPeriod | null> {
  const period = await prisma.monthlyClose.findUnique({ where: { id } });
  if (!period) return null;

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

/**
 * 勤怠（/admin/daily・/admin/monthly）・売上・PLなどの閲覧系クエリで使う従業員スコープ。
 * 店長も自店舗以外で勤務した従業員（人件費按分・多店舗勤務）を把握できるよう
 * 全店舗を対象にする（2026-07-04、宮岸店長が伊関の富士見台店勤務を見られない不具合の対応）。
 * 個人情報の閲覧・編集や、修正申請・有給の承認権限はこれとは別に店舗単位で制限されたまま。
 */
export function employeeWhereForSession(
  session: SessionUser,
): Prisma.EmployeeWhereInput {
  if (session.role === "OWNER" || session.role === "MANAGER") {
    return { isActive: true };
  }
  return { id: "__none__" };
}

export function storeWhereForSession(
  session: SessionUser,
): Prisma.StoreWhereInput {
  if (session.role === "OWNER" || session.role === "MANAGER") return {};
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
