export type AttendanceWorkBlock = {
  kind: "work";
  storeId: string;
  start: string;
  end: string;
};

export type AttendanceMoveBlock = {
  kind: "move";
  toStoreId: string;
  start: string;
  end: string;
};

export type AttendanceTimelineBlock = AttendanceWorkBlock | AttendanceMoveBlock;

export type AttendanceDayDetail = {
  workDate: string;
  workDateLabel: string;
  isActive: boolean;
  hasStoreMove: boolean;
  status: string;
  activeStoreId: string | null;
  clockIn: string | null;
  clockOut: string | null;
  breakMinutes: number;
  blocks: AttendanceTimelineBlock[];
};
