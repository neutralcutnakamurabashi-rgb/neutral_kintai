export type CorrectionListItem = {
  id: string;
  employeeName: string;
  storeName: string;
  date: string;
  field: "clock_in" | "clock_out" | "break";
  fieldLabel: string;
  beforeValue: string;
  afterValue: string;
  reasonLabel: string;
  requestedAt: string;
  status: "pending" | "approved" | "rejected";
  workHoursAfter?: string;
  actualDecimalAfter?: number;
};

export type CorrectionContext = {
  workDateKey: string;
  workDateLabel: string;
  storeId: string;
  clockInMinutes: number;
  clockOutMinutes: number;
  breakMinutes: number;
};
