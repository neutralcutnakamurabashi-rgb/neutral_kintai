import type { StorePlSummary } from "@/lib/admin/types";
import { regularPlHours } from "@/lib/pl/summary";

/** 管理版の正社員時給換算：1日8時間 */
export const MONTHLY_HOURS_PER_DAY = 8;

/** PL用人件費のみ。給与計算には使わない。 */
export const ISEKI_PL_HOURLY_YEN = 1995;
export const ISEKI_EMPLOYEE_ID = "iseki";

/** 給与の交通費が空のときの、正社員パッケージ用の交通費 */
export const DEFAULT_MONTHLY_COMMUTE_YEN: Record<string, number> = {
  miyagishi: 8856,
};

export function resolvePlCommuteYen(
  employeeId: string,
  payrollCommuteYen: number | undefined,
): number {
  if (payrollCommuteYen) return payrollCommuteYen;
  return DEFAULT_MONTHLY_COMMUTE_YEN[employeeId] ?? 0;
}

export type PlLaborEmployee = {
  id: string;
  role: "employee" | "manager" | "owner";
  employmentType: "hourly" | "monthly";
  hourlyRate: number | null;
  monthlySalary: number | null;
  overtimeRate: number | null;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  homeStoreName: string;
  commuteYen: number;
  workingDays: number;
};

export type PlHourRow = {
  employeeId: string;
  employeeName: string;
  storeName: string;
  workHours: number;
  overtimeHours: number;
  moveHours: number;
};

export function monthlyPackageYen(employee: PlLaborEmployee): number {
  return (
    (employee.monthlySalary ?? 0) +
    employee.healthInsuranceYen +
    employee.pensionInsuranceYen +
    employee.commuteYen
  );
}

/** 管理版: （基本給+社保+交通費）÷出勤日÷8時間。途中は切り捨て。 */
export function monthlyDerivedHourlyYen(
  packageYen: number,
  workingDays: number,
): number {
  if (workingDays <= 0 || packageYen <= 0) return 0;
  const dailyYen = Math.trunc(packageYen / workingDays);
  return Math.trunc(dailyYen / MONTHLY_HOURS_PER_DAY);
}

function hourlyStoreCost(
  row: PlHourRow,
  hourlyRate: number,
  overtimeRate: number | null,
): number {
  const regularHours = regularPlHours(row.workHours, row.overtimeHours);
  const otRate = overtimeRate ?? hourlyRate;
  return (
    Math.round(regularHours * hourlyRate) +
    Math.round(row.overtimeHours * otRate)
  );
}

function computeEmployeeStoreCosts(
  employee: PlLaborEmployee | undefined,
  rows: PlHourRow[],
): Map<string, number | null> {
  const costs = new Map<string, number | null>();
  if (!employee) {
    for (const row of rows) costs.set(row.storeName, null);
    return costs;
  }

  if (employee.id === ISEKI_EMPLOYEE_ID) {
    for (const row of rows) {
      costs.set(
        row.storeName,
        hourlyStoreCost(row, ISEKI_PL_HOURLY_YEN, employee.overtimeRate),
      );
    }
    return costs;
  }

  if (employee.employmentType === "hourly") {
    if (employee.hourlyRate == null) {
      for (const row of rows) costs.set(row.storeName, null);
      return costs;
    }
    for (const row of rows) {
      costs.set(
        row.storeName,
        hourlyStoreCost(row, employee.hourlyRate, employee.overtimeRate),
      );
    }
    return costs;
  }

  if (employee.monthlySalary == null) {
    for (const row of rows) costs.set(row.storeName, null);
    return costs;
  }

  const packageYen = monthlyPackageYen(employee);
  const otRate = employee.overtimeRate ?? 0;

  if (rows.length === 1) {
    const row = rows[0];
    costs.set(
      row.storeName,
      packageYen + Math.round(row.overtimeHours * otRate),
    );
    return costs;
  }

  const derivedHourly = monthlyDerivedHourlyYen(packageYen, employee.workingDays);
  const homeRow = rows.find((row) => row.storeName === employee.homeStoreName);
  const otherRows = rows.filter(
    (row) => row.storeName !== employee.homeStoreName,
  );

  let otherRegularTotal = 0;
  for (const row of otherRows) {
    const regularHours = regularPlHours(row.workHours, row.overtimeHours);
    const regularCost = Math.round(regularHours * derivedHourly);
    otherRegularTotal += regularCost;
    costs.set(
      row.storeName,
      regularCost + Math.round(row.overtimeHours * otRate),
    );
  }

  if (homeRow) {
    costs.set(
      homeRow.storeName,
      packageYen - otherRegularTotal + Math.round(homeRow.overtimeHours * otRate),
    );
    return costs;
  }

  // 所属店の行が無いときは、一番長い店に残額を載せる
  const residualStore = [...otherRows].sort(
    (a, b) => b.workHours - a.workHours,
  )[0];
  if (residualStore) {
    costs.set(
      residualStore.storeName,
      (costs.get(residualStore.storeName) ?? 0) +
        (packageYen - otherRegularTotal),
    );
  }
  return costs;
}

export function attachPlLaborCosts(
  rows: PlHourRow[],
  employees: PlLaborEmployee[],
): StorePlSummary[] {
  const byId = new Map(employees.map((employee) => [employee.id, employee]));
  const rowsByEmployee = new Map<string, PlHourRow[]>();
  for (const row of rows) {
    const list = rowsByEmployee.get(row.employeeId) ?? [];
    list.push(row);
    rowsByEmployee.set(row.employeeId, list);
  }

  const costByKey = new Map<string, number | null>();
  for (const [employeeId, employeeRows] of rowsByEmployee) {
    const costs = computeEmployeeStoreCosts(byId.get(employeeId), employeeRows);
    for (const row of employeeRows) {
      costByKey.set(
        `${employeeId}:${row.storeName}`,
        costs.get(row.storeName) ?? null,
      );
    }
  }

  return rows.map((row) => ({
    employeeName: row.employeeName,
    storeName: row.storeName,
    workHours: row.workHours,
    overtimeHours: row.overtimeHours,
    moveHours: row.moveHours,
    laborCostYen: costByKey.get(`${row.employeeId}:${row.storeName}`) ?? null,
  }));
}
