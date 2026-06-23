import type { TimeEntryType } from "@prisma/client";

import { formatJstDateKey, getJstDayBounds } from "@/lib/time/dates";
import { parseMoveToStoreId } from "@/lib/time/parse-entry";
import type { TimeEntryInput } from "@/lib/time/types";
import { prisma } from "@/lib/prisma";

export async function loadTodayTimeEntries(
  employeeId: string,
  workDateKey = formatJstDateKey(new Date()),
): Promise<TimeEntryInput[]> {
  const { start, end } = getJstDayBounds(workDateKey);

  const entries = await prisma.timeEntry.findMany({
    where: {
      employeeId,
      recordedAt: { gte: start, lt: end },
    },
    orderBy: { recordedAt: "asc" },
  });

  return entries.map((entry) => ({
    type: entry.type as TimeEntryType,
    storeId: entry.storeId,
    recordedAt: entry.recordedAt,
    moveToStoreId: parseMoveToStoreId(entry.deviceLabel),
  }));
}
