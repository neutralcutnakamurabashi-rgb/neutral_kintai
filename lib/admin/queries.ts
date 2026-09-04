import type { UserRole } from "@prisma/client";

import type { Prisma } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import type { ClosingPeriod } from "@/lib/admin/context";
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
} from "@/lib/time/compute-session";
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
import {
  buildEffectiveWorkSession,
  buildEffectiveWorkSessionsBulk,
} from "@/lib/time/sync-session";
import { aggregateEmployeeMonths, aggregateStoreSummaries } from "@/lib/monthly/aggregate";
import {
  attachPlLaborCosts,
  resolvePlCommuteYen,
  type PlLaborEmployee,
} from "@/lib/pl/labor-cost";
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

async function findAdminEmployees(
  where: Prisma.EmployeeWhereInput,
): Promise<AdminEmployee[]> {
  const employees = await prisma.employee.findMany({
    where,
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
    monthlySalary: employee.monthlySalary,
    overtimeRate: employee.overtimeRate,
    healthInsuranceYen: employee.healthInsuranceYen,
    pensionInsuranceYen: employee.pensionInsuranceYen,
    employmentInsuranceEnrolled: employee.employmentInsuranceEnrolled,
    residentTaxYen: employee.residentTaxYen,
    dependents: employee.dependents,
    homeStoreId: employee.homeStoreId,
    homeStoreName: employee.homeStore.name,
    gasSheetName: employee.gasSheetName,
    salesSpreadsheetId: employee.salesSpreadsheetId,
    loginEmail: employee.user?.email ?? null,
  }));
}

export async function getAdminEmployees(
  session: SessionUser,
): Promise<AdminEmployee[]> {
  return findAdminEmployees(employeeWhereForSession(session));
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

function mergeConsecutiveStoreSegments(
  segments: DailyRecord["storeSegments"],
): DailyRecord["storeSegments"] {
  const merged: DailyRecord["storeSegments"] = [];
  for (const segment of segments) {
    const last = merged[merged.length - 1];
    if (last && last.storeId === segment.storeId) {
      last.end = segment.end;
    } else {
      merged.push({ ...segment });
    }
  }
  return merged;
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

  const sessionMap = await buildEffectiveWorkSessionsBulk(
    employees.map((employee) => employee.id),
    { startDate: period.startDate, endDate: period.endDate },
  );

  const records: DailyRecord[] = [];

  for (const employee of employees) {
    for (const dateKey of eachDateKeyInPeriod(
      period.startDate,
      period.endDate,
    )) {
      const computed = sessionMap.get(`${employee.id}:${dateKey}`);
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
        storeSegments: mergeConsecutiveStoreSegments(
          computed.segments
            .filter((segment) => segment.type === "WORK" && segment.storeId)
            .map((segment) => ({
              storeId: segment.storeId as string,
              storeName: storeNames.get(segment.storeId as string) ?? "—",
              start: formatJstTime(segment.startedAt),
              end: segment.endedAt ? formatJstTime(segment.endedAt) : null,
            })),
        ),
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

  const periodGasSynced =
    period.status === "closed" && period.id
      ? !!(await prisma.monthlyClose.findUnique({
          where: { id: period.id },
          select: { gasSyncedAt: true },
        }))?.gasSyncedAt
      : null;

  const aggregates = await aggregateEmployeeMonths(
    employees.map((employee) => employee.id),
    period,
  );

  return employees.map((employee) => {
    const aggregate = aggregates.get(employee.id);
    const paidLeaveDays = aggregate?.paidLeaveDays ?? 0;

    return {
      employeeId: employee.id,
      employeeName: employee.fullName,
      homeStoreId: employee.homeStoreId,
      employmentType: employee.employmentType,
      workingDays: aggregate?.workingDays ?? 0,
      totalHours: (aggregate?.totalMinutes ?? 0) / 60,
      regularHours: (aggregate?.regularMinutes ?? 0) / 60,
      overtimeHours: (aggregate?.overtimeMinutes ?? 0) / 60,
      paidLeaveDays,
      paidLeaveDaysLabel:
        paidLeaveDays > 0 ? formatLeaveDaysShort(paidLeaveDays) : "—",
      hourlyRate: employee.hourlyRate,
      gasSynced: periodGasSynced,
    };
  });
}

async function toPlLaborEmployees(
  employees: AdminEmployee[],
  period: { startDate: Date; endDate: Date },
  monthlyCloseId: string | null,
): Promise<PlLaborEmployee[]> {
  const employeeIds = employees.map((employee) => employee.id);
  const [commuteRows, workingDays] = await Promise.all([
    monthlyCloseId
      ? prisma.payrollEntry.findMany({
          where: {
            monthlyCloseId,
            employeeId: { in: employeeIds },
          },
          select: { employeeId: true, commuteYen: true },
        })
      : Promise.resolve([]),
    aggregateEmployeeMonths(employeeIds, period),
  ]);
  const commuteByEmployee = new Map(
    commuteRows.map((row) => [row.employeeId, row.commuteYen]),
  );

  return employees.map((employee) => ({
    id: employee.id,
    role: employee.role,
    employmentType: employee.employmentType,
    hourlyRate: employee.hourlyRate,
    monthlySalary: employee.monthlySalary,
    overtimeRate: employee.overtimeRate,
    healthInsuranceYen: employee.healthInsuranceYen,
    pensionInsuranceYen: employee.pensionInsuranceYen,
    homeStoreName: employee.homeStoreName,
    commuteYen: resolvePlCommuteYen(
      employee.id,
      commuteByEmployee.get(employee.id),
    ),
    workingDays: workingDays.get(employee.id)?.workingDays ?? 0,
  }));
}

async function computeLivePlRows(
  session: SessionUser,
  startDate: Date,
  endDate: Date,
  monthlyCloseId: string | null = null,
): Promise<StorePlSummary[]> {
  const employees = await getAdminEmployees(session);
  const storeNames = await getStoreNameMap();

  const aggregates = await aggregateStoreSummaries(
    employees.map((employee) => employee.id),
    { startDate, endDate },
  );
  const employeeNames = new Map(
    employees.map((employee) => [employee.id, employee.fullName]),
  );
  const laborEmployees = await toPlLaborEmployees(
    employees,
    { startDate, endDate },
    monthlyCloseId,
  );

  const hourRows = aggregates
    .map((item) => ({
      employeeId: item.employeeId,
      employeeName: employeeNames.get(item.employeeId) ?? "—",
      storeName: storeNames.get(item.storeId) ?? item.storeId,
      workHours: minutesToDecimalHours(item.workMinutes),
      overtimeHours: minutesToDecimalHours(item.overtimeMinutes),
      moveHours: minutesToDecimalHours(item.moveMinutes),
    }))
    .sort((a, b) =>
      `${a.storeName}-${a.employeeName}`.localeCompare(
        `${b.storeName}-${b.employeeName}`,
      ),
    );

  return attachPlLaborCosts(hourRows, laborEmployees);
}

export async function getPlSummaries(
  session: SessionUser,
  periodOverride?: ClosingPeriod,
): Promise<PlSummaryResult> {
  const period = periodOverride ?? (await getClosingPeriod());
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
      const employees = await getAdminEmployees(session);
      const laborEmployees = await toPlLaborEmployees(
        employees,
        period,
        period.id,
      );
      return {
        source: "closed",
        rows: attachPlLaborCosts(
          closedRows.map((row) => ({
            employeeId: row.employeeId,
            employeeName: row.employee.fullName,
            storeName: row.store.name,
            workHours: minutesToDecimalHours(row.workMinutes),
            overtimeHours: minutesToDecimalHours(row.overtimeMinutes),
            moveHours: minutesToDecimalHours(row.moveMinutes),
          })),
          laborEmployees,
        ),
      };
    }
  }

  return {
    source: "live",
    rows: await computeLivePlRows(
      session,
      period.startDate,
      period.endDate,
      period.id,
    ),
  };
}

export async function getPlSummariesForRange(
  session: SessionUser,
  startDate: Date,
  endDate: Date,
): Promise<StorePlSummary[]> {
  return computeLivePlRows(session, startDate, endDate);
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
