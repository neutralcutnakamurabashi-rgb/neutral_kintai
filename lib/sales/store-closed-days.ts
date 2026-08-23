import type { SessionUser } from "@/lib/auth/types";
import { getStoreClosedRule } from "@/lib/sales/store-hours";
import {
  formatJstDateKey,
  formatJstDateShort,
  isYearMonth,
  parseWorkDate,
  yearMonthDateKeys,
} from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export async function getStoreClosedOverrides(
  storeId: string,
  yearMonth: string,
): Promise<Map<string, boolean>> {
  if (!isYearMonth(yearMonth)) return new Map();

  const dateKeys = yearMonthDateKeys(yearMonth);
  const first = dateKeys[0];
  const last = dateKeys[dateKeys.length - 1];
  if (!first || !last) return new Map();

  const overrides = await prisma.storeClosedDay.findMany({
    where: {
      storeId,
      workDate: {
        gte: parseWorkDate(first),
        lte: parseWorkDate(last),
      },
    },
    select: { workDate: true, isClosed: true },
  });

  return new Map(
    overrides.map((row) => [formatJstDateKey(row.workDate), row.isClosed]),
  );
}

export async function setStoreClosedDay(
  reviewer: SessionUser,
  storeId: string,
  dateKey: string,
  isClosed: boolean,
): Promise<
  | { ok: true; isClosed: boolean; isOverride: boolean }
  | { ok: false; error: string; status: number }
> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "定休日の変更はオーナーのみ実行できます",
      status: 403,
    };
  }

  if (!DATE_PATTERN.test(dateKey)) {
    return { ok: false, error: "日付の形式が正しくありません", status: 400 };
  }

  const yearMonth = dateKey.slice(0, 7);
  if (!yearMonthDateKeys(yearMonth).includes(dateKey)) {
    return { ok: false, error: "その月にない日付です", status: 400 };
  }

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true, name: true },
  });
  if (!store) {
    return { ok: false, error: "店舗が見つかりません", status: 404 };
  }

  const defaultClosed = getStoreClosedRule(storeId, dateKey).isClosed;
  const workDate = parseWorkDate(dateKey);
  const matchesDefault = isClosed === defaultClosed;

  await prisma.$transaction(async (tx) => {
    if (matchesDefault) {
      await tx.storeClosedDay.deleteMany({
        where: { storeId, workDate },
      });
    } else {
      await tx.storeClosedDay.upsert({
        where: { storeId_workDate: { storeId, workDate } },
        create: { storeId, workDate, isClosed },
        update: { isClosed },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "STORE_CLOSED_DAY_UPDATED",
        target: `${store.name} / ${dateKey}`,
        detail: matchesDefault
          ? `${formatJstDateShort(dateKey)}を基本の定休日に戻した`
          : `${formatJstDateShort(dateKey)}を${isClosed ? "定休" : "営業"}に変更`,
      },
    });
  });

  return { ok: true, isClosed, isOverride: !matchesDefault };
}
