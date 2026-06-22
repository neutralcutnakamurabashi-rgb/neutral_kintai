export type AttendanceStatus =
  | "working"
  | "on_break"
  | "moving"
  | "off"
  | "paid_leave";

export type SessionSegmentDraft = {
  type: "WORK" | "MOVE";
  storeId: string | null;
  startedAt: Date;
  endedAt: Date | null;
};

export type SessionBreakDraft = {
  startedAt: Date | null;
  endedAt: Date | null;
  durationMinutes: number;
  isAutoDeducted: boolean;
};

export type TimeEntryInput = {
  type:
    | "CLOCK_IN"
    | "CLOCK_OUT"
    | "BREAK_START"
    | "BREAK_END"
    | "STORE_MOVE";
  storeId: string;
  recordedAt: Date;
  moveToStoreId: string | null;
};

export type ComputedWorkSession = {
  workDateKey: string;
  startedAt: Date | null;
  endedAt: Date | null;
  segments: SessionSegmentDraft[];
  breakRecords: SessionBreakDraft[];
  status: AttendanceStatus;
  activeStoreId: string | null;
  openMoveToStoreId: string | null;
  totalWorkMinutes: number | null;
  regularMinutes: number | null;
  overtimeMinutes: number | null;
  breakMinutesForDisplay: number;
  segmentSummary: string;
};
