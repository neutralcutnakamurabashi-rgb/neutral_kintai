import { getClosingPeriod } from "@/lib/admin/context";
import { formatJstDateKey, parseWorkDate } from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

export type EmployeeSalesSnapshot = {
  todayAmount: number | null;
  todayCustomerCount: number | null;
  periodAmount: number;
  periodCustomerCount: number;
  periodWorkingDays: number;
};

export async function getEmployeeSalesSnapshots(
  employeeIds: string[],
  todayKey = formatJstDateKey(new Date()),
): Promise<Map<string, EmployeeSalesSnapshot>> {
  const map = new Map<string, EmployeeSalesSnapshot>();
  if (employeeIds.length === 0) return map;

  const period = await getClosingPeriod();
  const todayDate = parseWorkDate(todayKey);
  const periodStart = period.startDate;
  const periodEnd = period.endDate;

  const records = await prisma.dailySales.findMany({
    where: {
      employeeId: { in: employeeIds },
      OR: [
        {
          workDate: {
            gte: periodStart,
            lte: periodEnd,
          },
        },
        { workDate: todayDate },
      ],
    },
    select: {
      employeeId: true,
      workDate: true,
      amount: true,
      customerCount: true,
    },
  });

  for (const employeeId of employeeIds) {
    map.set(employeeId, {
      todayAmount: null,
      todayCustomerCount: null,
      periodAmount: 0,
      periodCustomerCount: 0,
      periodWorkingDays: 0,
    });
  }

  for (const record of records) {
    const snapshot = map.get(record.employeeId);
    if (!snapshot) continue;

    const inPeriod =
      record.workDate >= periodStart && record.workDate <= periodEnd;

    if (inPeriod) {
      snapshot.periodAmount += record.amount;
      snapshot.periodCustomerCount += record.customerCount;
      snapshot.periodWorkingDays += 1;
    }

    if (formatJstDateKey(record.workDate) === todayKey) {
      snapshot.todayAmount = record.amount;
      snapshot.todayCustomerCount = record.customerCount;
    }
  }

  return map;
}
