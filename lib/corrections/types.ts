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
  /** 対象日がすでに退勤済みか。未退勤なら給与上は退勤時に1時間控除される */
  clockedOut: boolean;
  /** 前日など、未退勤の過去勤務日を修正している */
  isOpenPastSession?: boolean;
  /** 退勤済みの前日勤務を、翌日に修正している */
  isRecentPastSession?: boolean;
};
