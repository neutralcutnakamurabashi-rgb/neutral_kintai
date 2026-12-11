import type { AttendanceStatus } from "@/lib/attendance/status";

export type AdminStore = {
  id: string;
  name: string;
  shortName: string;
  tabletLabel: string | null;
};

export type AdminEmployee = {
  id: string;
  name: string;
  fullName: string;
  role: "employee" | "manager" | "owner";
  employmentType: "hourly" | "monthly";
  hourlyRate: number | null;
  monthlySalary: number | null;
  overtimeRate: number | null;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  employmentInsuranceEnrolled: boolean;
  residentTaxYen: number;
  dependents: number;
  homeStoreId: string;
  homeStoreName: string;
  gasSheetName: string | null;
  salesSpreadsheetId: string | null;
  loginEmail: string | null;
};

export type AdminEmployeeProfile = {
  nameKana: string | null;
  hireDate: string | null;
  birthDate: string | null;
  hireDateLabel: string | null;
  birthDateLabel: string | null;
  postalCode: string | null;
  address: string | null;
  phone: string | null;
  bloodType: "A" | "B" | "O" | "AB" | null;
  myNumber: string | null;
  employmentInsuranceNumber: string | null;
  smallBusinessMutualAid: string | null;
};

export type AdminEmployeeDetail = {
  id: string;
  name: string;
  fullName: string;
  role: AdminEmployee["role"];
  employmentType: AdminEmployee["employmentType"];
  hourlyRate: number | null;
  monthlySalary: number | null;
  overtimeRate: number | null;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  employmentInsuranceEnrolled: boolean;
  residentTaxYen: number;
  dependents: number;
  homeStoreId: string;
  homeStoreName: string;
  loginEmail: string | null;
  gasSheetName: string | null;
  salesSpreadsheetId: string | null;
  profile: AdminEmployeeProfile;
  tenureLabel: string | null;
  today: {
    status: AttendanceStatus;
    statusLabel: string;
    since: string;
    segment: string;
    storeName: string;
  };
  sales: {
    latestAmount: number | null;
    latestCustomers: number | null;
    /** 直近の売上が今日より前の場合の短縮日付ラベル（例: "7/2"）。今日分なら null */
    latestSalesDateLabel: string | null;
    periodAmount: number;
    periodCustomers: number;
  };
};

export type AdminSalesManagementRow = {
  id: string;
  fullName: string;
  homeStoreName: string;
  hasSalesSheet: boolean;
  periodAmount: number;
  periodCustomers: number;
};

export type AdminSalesManagementDetail = {
  id: string;
  fullName: string;
  homeStoreName: string;
  salesSpreadsheetId: string | null;
  latestAmount: number | null;
  latestCustomers: number | null;
  /** 直近の売上が今日より前の場合の短縮日付ラベル（例: "7/2"）。今日分なら null */
  latestSalesDateLabel: string | null;
  periodAmount: number;
  periodCustomers: number;
  periodStart: string;
  periodEnd: string;
  rows: AdminDailySalesRow[];
};

export type AdminDailySalesRow = {
  workDate: string;
  dateLabel: string;
  amount: number;
  customerCount: number;
  source: "sheet" | "kiosk" | "admin" | "register" | "register_and_manual";
};

export type DashboardRow = {
  employeeId: string;
  employeeName: string;
  storeName: string;
  status: AttendanceStatus;
  since: string;
  segment: string;
  latestSales: number | null;
  latestCustomers: number | null;
  /** 直近の売上が今日より前の場合の短縮日付ラベル（例: "7/2"）。今日分なら null */
  latestSalesDateLabel: string | null;
  periodSales: number;
  periodCustomers: number;
};

export type DashboardStats = {
  workingCount: number;
  breakCount: number;
  offCount: number;
  pendingCorrectionCount: number;
  unclosedSessionCount: number;
};

export type UnclosedSessionRow = {
  employeeId: string;
  employeeName: string;
  workDateKey: string;
  workDateLabel: string;
  clockIn: string;
  storeName: string;
};

export type DailyRecord = {
  id: string;
  date: string;
  dateLabel: string;
  employeeId: string;
  employeeName: string;
  storeId: string;
  storeName: string;
  clockIn: string | null;
  clockOut: string | null;
  breakTime: string | null;
  workHours: string | null;
  regularHours: string | null;
  overtimeHours: string | null;
  actualDecimal: number | null;
  status: AttendanceStatus;
  segments: string;
  storeSegments: Array<{
    storeId: string;
    storeName: string;
    start: string;
    end: string | null;
  }>;
  hasCorrection: boolean;
  isActive: boolean;
  hasStoreMove: boolean;
  activeStoreId: string | null;
};

export type GasPreviewRow = {
  dateLabel: string;
  employeeName: string;
  clockIn: string;
  breakTime: string;
  clockOut: string;
  workHours: string;
  regularHours: string;
  overtimeHours: string | null;
  actualDecimal: number;
};

export type MonthlyEmployeeSummary = {
  employeeId: string;
  employeeName: string;
  homeStoreId: string;
  employmentType: "hourly" | "monthly";
  workingDays: number;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  paidLeaveDays: number;
  paidLeaveDaysLabel: string;
  hourlyRate: number | null;
  gasSynced: boolean | null;
};

export type StorePlSummary = {
  employeeName: string;
  storeName: string;
  workHours: number;
  overtimeHours: number;
  moveHours: number;
  laborCostYen: number | null;
};

export type PlSummaryResult = {
  rows: StorePlSummary[];
  source: "closed" | "live";
};

export type AuditLogItem = {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
};
