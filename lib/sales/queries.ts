import { getCurrentPayrollPeriod } from "@/lib/monthly/period";
import { formatJstDateKey, parseWorkDate } from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

/** 「直近の売上」を探索する遡り日数。長期休業を考慮して30日分見る */
const LATEST_SALES_LOOKBACK_DAYS = 30;

export type EmployeeSalesSnapshot = {
  todayAmount: number | null;
  todayCustomerCount: number | null;
  latestAmount: number | null;
  latestCustomerCount: number | null;
  /** 直近の売上が「今日」より前の場合の日付キー（今日分なら null） */
  latestDateKey: string | null;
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

  const period = getCurrentPayrollPeriod(todayKey);
  const todayDate = parseWorkDate(todayKey);
  const periodStart = period.startDate;
  const periodEnd = period.endDate;
  const lookbackDate = new Date(
    todayDate.getTime() - LATEST_SALES_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  );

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
        { workDate: { gte: lookbackDate, lte: todayDate } },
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
      latestAmount: null,
      latestCustomerCount: null,
      latestDateKey: null,
      periodAmount: 0,
      periodCustomerCount: 0,
      periodWorkingDays: 0,
    });
  }

  const latestDateKeyByEmployee = new Map<string, string>();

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

    const recordDateKey = formatJstDateKey(record.workDate);

    if (recordDateKey === todayKey) {
      snapshot.todayAmount = record.amount;
      snapshot.todayCustomerCount = record.customerCount;
    }

    if (record.workDate <= todayDate) {
      const currentLatest = latestDateKeyByEmployee.get(record.employeeId);
      if (!currentLatest || recordDateKey > currentLatest) {
        latestDateKeyByEmployee.set(record.employeeId, recordDateKey);
        snapshot.latestAmount = record.amount;
        snapshot.latestCustomerCount = record.customerCount;
        snapshot.latestDateKey =
          recordDateKey === todayKey ? null : recordDateKey;
      }
    }
  }

  return map;
}
