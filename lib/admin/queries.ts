import type { UserRole } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import {
  correctionWhereForSession,
  eachDateKeyInPeriod,
  employeeWhereForSession,
  formatTodayLabel,
  getClosingPeriod,
  storeWhereForSession,
} from "@/lib/admin/context";
import type {
  AdminEmployee,
  AdminStore,
  AuditLogItem,
  DailyRecord,
  DashboardRow,
  DashboardStats,
  GasPreviewRow,
  MonthlyEmployeeSummary,
  PlSummaryResult,
  StorePlSummary,
} from "@/lib/admin/types";
import type { AttendanceStatus } from "@/lib/attendance/status";
import {
  minutesToDecimalHours,
  minutesToHourDisplay,
  roundMinutesForPayroll,
} from "@/lib/time/compute-session";
import { REGULAR_MINUTES_PER_DAY } from "@/lib/time/constants";
import { sumPaidLeaveUsageInPeriod } from "@/lib/paid-leave/balance";
import { formatLeaveDaysShort } from "@/lib/paid-leave/format";
import { EMPLOYEE_ORDER_BY } from "@/lib/employee/sort-order";
import { getUnclosedSessionCount } from "@/lib/admin/open-sessions";
import { getEmployeeSalesSnapshots } from "@/lib/sales/queries";
import {
  formatJstDateKey,
  formatJstDateLabel,
  formatJstDateShort,
  formatJstTime,
} from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

function mapRole(role: UserRole): AdminEmployee["role"] {
  switch (role) {
    case "OWNER":
      return "owner";
    case "MANAGER":
      return "manager";
    default:
      return "employee";
  }
}

export async function getAdminStores(session: SessionUser): Promise<AdminStore[]> {
  return prisma.store.findMany({
    where: storeWhereForSession(session),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      shortName: true,
      tabletLabel: true,
    },
  });
}

export async function getAdminEmployees(
  session: SessionUser,
): Promise<AdminEmployee[]> {
  const employees = await prisma.employee.findMany({
    where: employeeWhereForSession(session),
    include: {
      homeStore: { select: { name: true } },
      user: { select: { email: true } },
    },
    orderBy: EMPLOYEE_ORDER_BY,
  });

  return employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    fullName: employee.fullName,
    role: mapRole(employee.role),
    employmentType:
      employee.employmentType === "HOURLY" ? "hourly" : "monthly",
    hourlyRate: employee.hourlyRate,
    homeStoreId: employee.homeStoreId,
    homeStoreName: employee.homeStore.name,
    gasSheetName: employee.gasSheetName,
    salesSpreadsheetId: employee.salesSpreadsheetId,
    loginEmail: employee.user?.email ?? null,
  }));
}

async function getStoreNameMap(): Promise<Map<string, string>> {
  const stores = await prisma.store.findMany({
    select: { id: true, name: true },
  });
  return new Map(stores.map((store) => [store.id, store.name]));
}

export async function getDashboardData(session: SessionUser): Promise<{
  todayLabel: string;
  stats: DashboardStats;
  rows: DashboardRow[];
}> {
  const todayKey = formatJstDateKey(new Date());
  const employees = await getAdminEmployees(session);
  const storeNames = await getStoreNameMap();

  const [pendingCorrectionCount, paidLeaveToday, unclosedSessionCount] =
    await Promise.all([
    prisma.correction.count({
      where: { ...correctionWhereForSession(session), status: "PENDING" },
    }),
    prisma.paidLeave.findMany({
      where: { leaveDate: new Date(`${todayKey}T00:00:00.000Z`) },
      select: { employeeId: true },
    }),
    getUnclosedSessionCount(session),
  ]);

  const paidLeaveSet = new Set(paidLeaveToday.map((item) => item.employeeId));
  const salesSnapshots = await getEmployeeSalesSnapshots(
    employees.map((employee) => employee.id),
    todayKey,
  );
  const rows: DashboardRow[] = [];

  function salesFields(employeeId: string) {
    const sales = salesSnapshots.get(employeeId);
    return {
      latestSales: sales?.latestAmount ?? null,
      latestCustomers: sales?.latestCustomerCount ?? null,
      latestSalesDateLabel: sales?.latestDateKey
        ? formatJstDateShort(sales.latestDateKey)
        : null,
      periodSales: sales?.periodAmount ?? 0,
      periodCustomers: sales?.periodCustomerCount ?? 0,
    };
  }

  for (const employee of employees) {
    if (paidLeaveSet.has(employee.id)) {
      rows.push({
        employeeId: employee.id,
        employeeName: employee.fullName,
        storeName: storeNames.get(employee.homeStoreId) ?? "—",
        status: "paid_leave",
        since: "—",
        segment: "有給",
        ...salesFields(employee.id),
      });
      continue;
    }

    const computed = await buildEffectiveWorkSession(employee.id, todayKey);

    if (!computed?.startedAt) {
      rows.push({
        employeeId: employee.id,
        employeeName: employee.fullName,
        storeName: storeNames.get(employee.homeStoreId) ?? "—",
        status: "off",
        since: "—",
        segment: "未出勤",
        ...salesFields(employee.id),
      });
      continue;
    }

    const activeStoreId = computed.activeStoreId ?? employee.homeStoreId;
    rows.push({
      employeeId: employee.id,
      employeeName: employee.fullName,
      storeName: storeNames.get(activeStoreId) ?? "—",
      status: computed.status as AttendanceStatus,
      since: formatJstTime(computed.startedAt),
      segment:
        computed.status === "off" && computed.endedAt
          ? `${storeNames.get(activeStoreId)?.replace("店", "") ?? ""} 退勤済`
          : computed.segmentSummary,
      ...salesFields(employee.id),
    });
  }

  const stats: DashboardStats = {
    workingCount: rows.filter(
      (row) => row.status === "working" || row.status === "moving",
    ).length,
    breakCount: rows.filter((row) => row.status === "on_break").length,
    offCount: rows.filter(
      (row) => row.status === "off" && row.segment === "未出勤",
    ).length,
    pendingCorrectionCount,
    unclosedSessionCount,
  };

  return { todayLabel: formatTodayLabel(), stats, rows };
}

export async function getDailyRecords(
  session: SessionUser,
): Promise<{ records: DailyRecord[]; stores: AdminStore[] }> {
  const period = await getClosingPeriod();
  const employees = await getAdminEmployees(session);
  const stores = await getAdminStores(session);
  const storeNames = await getStoreNameMap();

  const pendingCorrections = await prisma.correction.findMany({
    where: {
      ...correctionWhereForSession(session),
      status: "PENDING",
    },
    select: { employeeId: true, workDate: true },
  });

  const pendingKeys = new Set(
    pendingCorrections.map(
      (item) => `${item.employeeId}:${formatJstDateKey(item.workDate)}`,
    ),
  );

  const records: DailyRecord[] = [];

  for (const employee of employees) {
    for (const dateKey of eachDateKeyInPeriod(
      period.startDate,
      period.endDate,
    )) {
      const computed = await buildEffectiveWorkSession(employee.id, dateKey);
      if (!computed?.startedAt) continue;

      const workStoreId =
        computed.activeStoreId ??
        computed.segments.find(
          (segment) => segment.type === "WORK" && segment.storeId,
        )?.storeId ??
        employee.homeStoreId;

      records.push({
        id: `${employee.id}-${dateKey}`,
        date: dateKey,
        dateLabel: formatJstDateLabel(dateKey),
        employeeId: employee.id,
        employeeName: employee.fullName,
        storeId: workStoreId,
        storeName: storeNames.get(workStoreId) ?? "—",
        clockIn: formatJstTime(computed.startedAt),
        clockOut: computed.endedAt ? formatJstTime(computed.endedAt) : null,
        breakTime: minutesToHourDisplay(computed.breakMinutesForDisplay),
        workHours:
          computed.totalWorkMinutes != null
            ? minutesToHourDisplay(computed.totalWorkMinutes)
            : null,
        regularHours:
          computed.regularMinutes != null
            ? minutesToHourDisplay(computed.regularMinutes)
            : null,
        overtimeHours:
          computed.overtimeMinutes && computed.overtimeMinutes > 0
            ? minutesToHourDisplay(computed.overtimeMinutes)
            : null,
        actualDecimal:
          computed.totalWorkMinutes != null
            ? minutesToDecimalHours(computed.totalWorkMinutes)
            : null,
        status: computed.status as AttendanceStatus,
        segments: computed.segmentSummary,
        storeSegments: computed.segments
          .filter((segment) => segment.type === "WORK" && segment.storeId)
          .map((segment) => ({
            storeId: segment.storeId as string,
            storeName: storeNames.get(segment.storeId as string) ?? "—",
            start: formatJstTime(segment.startedAt),
            end: segment.endedAt ? formatJstTime(segment.endedAt) : null,
          })),
        hasCorrection: pendingKeys.has(`${employee.id}:${dateKey}`),
        isActive: !computed.endedAt,
        hasStoreMove: computed.segments.some((segment) => segment.type === "MOVE"),
        activeStoreId: computed.activeStoreId,
      });
    }
  }

  records.sort((a, b) => b.date.localeCompare(a.date));

  return { records, stores };
}

export function toGasPreviewRow(record: DailyRecord): GasPreviewRow {
  return {
    dateLabel: record.dateLabel,
    employeeName: record.employeeName,
    clockIn: record.clockIn ?? "—",
    breakTime: record.breakTime ?? "—",
    clockOut: record.clockOut ?? "—",
    workHours: record.workHours ?? "—",
    regularHours: record.regularHours ?? "—",
    overtimeHours: record.overtimeHours,
    actualDecimal: record.actualDecimal ?? 0,
  };
}

export async function getPendingCorrectionCount(
  session: SessionUser,
): Promise<number> {
  return prisma.correction.count({
    where: {
      status: "PENDING",
      ...correctionWhereForSession(session),
    },
  });
}

export async function getGlobalPendingCorrectionCount(): Promise<number> {
  return prisma.correction.count({
    where: { status: "PENDING" },
  });
}

export async function getMonthlySummaries(
  session: SessionUser,
): Promise<MonthlyEmployeeSummary[]> {
  const period = await getClosingPeriod();
  const employees = await getAdminEmployees(session);

  const summaries: MonthlyEmployeeSummary[] = [];

  const periodGasSynced =
    period.status === "closed" && period.id
      ? !!(await prisma.monthlyClose.findUnique({
          where: { id: period.id },
          select: { gasSyncedAt: true },
        }))?.gasSyncedAt
      : null;

  for (const employee of employees) {
    let workingDays = 0;
    let totalMinutes = 0;
    let regularMinutes = 0;
    let overtimeMinutes = 0;

    for (const dateKey of eachDateKeyInPeriod(
      period.startDate,
      period.endDate,
    )) {
      const computed = await buildEffectiveWorkSession(employee.id, dateKey);
      if (!computed?.startedAt) continue;

      workingDays += 1;
      if (computed.totalWorkMinutes != null) {
        const roundedTotal = roundMinutesForPayroll(computed.totalWorkMinutes);
        totalMinutes += roundedTotal;
        regularMinutes += Math.min(roundedTotal, REGULAR_MINUTES_PER_DAY);
        overtimeMinutes += Math.max(0, roundedTotal - REGULAR_MINUTES_PER_DAY);
      }
    }

    const paidLeaveDays = await sumPaidLeaveUsageInPeriod(
      employee.id,
      period.startDate,
      period.endDate,
    );

    const gasSynced = periodGasSynced;

    summaries.push({
      employeeId: employee.id,
      employeeName: employee.fullName,
      homeStoreId: employee.homeStoreId,
      employmentType: employee.employmentType,
      workingDays,
      totalHours: totalMinutes / 60,
      regularHours: regularMinutes / 60,
      overtimeHours: overtimeMinutes / 60,
      paidLeaveDays,
      paidLeaveDaysLabel:
        paidLeaveDays > 0 ? formatLeaveDaysShort(paidLeaveDays) : "—",
      hourlyRate: employee.hourlyRate,
      gasSynced,
    });
  }

  return summaries;
}

export async function getPlSummaries(
  session: SessionUser,
): Promise<PlSummaryResult> {
  const period = await getClosingPeriod();
  const employeeFilter = employeeWhereForSession(session);

  if (period.status === "closed" && period.id) {
    const closedRows = await prisma.storeSummary.findMany({
      where: {
        monthlyCloseId: period.id,
        employee: employeeFilter,
      },
      include: {
        employee: { select: { fullName: true } },
        store: { select: { name: true } },
      },
      orderBy: [{ store: { name: "asc" } }, { employee: { fullName: "asc" } }],
    });

    if (closedRows.length > 0) {
      return {
        source: "closed",
        rows: closedRows.map((row) => ({
          employeeName: row.employee.fullName,
          storeName: row.store.name,
          workHours: minutesToDecimalHours(row.workMinutes),
          moveHours: minutesToDecimalHours(row.moveMinutes),
        })),
      };
    }
  }

  const storeNames = await getStoreNameMap();

  const sessions = await prisma.workSession.findMany({
    where: {
      workDate: {
        gte: period.startDate,
        lte: period.endDate,
      },
      employee: employeeFilter,
    },
    include: {
      employee: { select: { fullName: true } },
      segments: true,
    },
  });

  const totals = new Map<
    string,
    {
      employeeName: string;
      storeName: string;
      workMinutes: number;
      moveMinutes: number;
    }
  >();

  for (const session of sessions) {
    const segments = [...session.segments].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
    );
    const storeMinutes = new Map<string, { work: number; move: number }>();
    let lastWorkStoreId: string | null = null;

    for (const segment of segments) {
      if (!segment.endedAt) continue;

      const minutes = Math.max(
        0,
        Math.floor(
          (segment.endedAt.getTime() - segment.startedAt.getTime()) / 60_000,
        ),
      );

      if (segment.type === "WORK" && segment.storeId) {
        const current = storeMinutes.get(segment.storeId) ?? {
          work: 0,
          move: 0,
        };
        current.work += minutes;
        storeMinutes.set(segment.storeId, current);
        lastWorkStoreId = segment.storeId;
      }

      if (segment.type === "MOVE" && lastWorkStoreId) {
        const current = storeMinutes.get(lastWorkStoreId) ?? {
          work: 0,
          move: 0,
        };
        current.move += minutes;
        storeMinutes.set(lastWorkStoreId, current);
      }
    }

    for (const [storeId, minutes] of storeMinutes) {
      const key = `${session.employee.fullName}:${storeId}`;
      const current = totals.get(key) ?? {
        employeeName: session.employee.fullName,
        storeName: storeNames.get(storeId) ?? storeId,
        workMinutes: 0,
        moveMinutes: 0,
      };
      current.workMinutes += minutes.work;
      current.moveMinutes += minutes.move;
      totals.set(key, current);
    }
  }

  return {
    source: "live",
    rows: Array.from(totals.values())
      .map((item) => ({
        employeeName: item.employeeName,
        storeName: item.storeName,
        workHours: minutesToDecimalHours(item.workMinutes),
        moveHours: minutesToDecimalHours(item.moveMinutes),
      }))
      .sort((a, b) =>
        `${a.storeName}-${a.employeeName}`.localeCompare(
          `${b.storeName}-${b.employeeName}`,
        ),
      ),
  };
}

export async function getAuditLogs(): Promise<AuditLogItem[]> {
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return logs.map((log) => ({
    id: log.id,
    at: log.createdAt.toLocaleString("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
    actor: log.actorName,
    action: log.action,
    target: log.target,
    detail: log.detail ?? "",
  }));
}

export async function getEmployeeDailyPreview(
  session: SessionUser,
  employeeId: string,
): Promise<{ employeeName: string; rows: DailyRecord[] } | null> {
  const rows = await getEmployeeMonthlyDailyRecords(session, employeeId);
  if (rows.length === 0) return null;

  return {
    employeeName: rows[0].employeeName,
    rows: rows.slice(0, 8),
  };
}

export async function getEmployeeMonthlyDailyRecords(
  session: SessionUser,
  employeeId: string,
): Promise<DailyRecord[]> {
  const { records } = await getDailyRecords(session);
  return records
    .filter((record) => record.employeeId === employeeId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function getMonthlyDailyRecordsByEmployee(
  session: SessionUser,
): Promise<Record<string, DailyRecord[]>> {
  const { records } = await getDailyRecords(session);
  const map: Record<string, DailyRecord[]> = {};

  for (const record of records) {
    if (!map[record.employeeId]) {
      map[record.employeeId] = [];
    }
    map[record.employeeId].push(record);
  }

  for (const rows of Object.values(map)) {
    rows.sort((a, b) => a.date.localeCompare(b.date));
  }

  return map;
}
