export type KioskStore = {
  id: string;
  name: string;
  shortName: string;
  tabletLabel: string | null;
};

export type KioskEmployee = {
  id: string;
  name: string;
  fullName: string;
  homeStoreId: string;
};

export type KioskPunchType =
  | "CLOCK_IN"
  | "CLOCK_OUT"
  | "BREAK_START"
  | "BREAK_END"
  | "STORE_MOVE";

export type KioskBootstrap = {
  currentStore: KioskStore | null;
  stores: KioskStore[];
  employees: KioskEmployee[];
};

export type KioskOpenSession = {
  workDateKey: string;
  workDateLabel: string;
  clockIn: string;
  storeId: string;
  pendingClockOutCorrection: boolean;
};

export type KioskVerifyPinResult = {
  ok: true;
  openSession: KioskOpenSession | null;
  openSessions: KioskOpenSession[];
};
