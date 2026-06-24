import { minutesToDecimalHours } from "@/lib/time/compute-session";

export type CorrectionField = "clock_in" | "clock_out" | "break";

export type CorrectionReasonId =
  | "forgot"
  | "mistake"
  | "no_break"
  | "mismatch";

export const correctionReasonOptions: {
  id: CorrectionReasonId;
  label: string;
}[] = [
  { id: "forgot", label: "打刻忘れ" },
  { id: "mistake", label: "打刻間違え" },
  { id: "no_break", label: "休憩が取れなかった" },
  { id: "mismatch", label: "記録と実態が違った" },
];

export const correctionFieldOptions: {
  id: CorrectionField;
  label: string;
  defaultMinutes: number;
  isDuration: boolean;
  min: number;
  max: number;
  step: number;
}[] = [
  {
    id: "clock_in",
    label: "出社時刻",
    defaultMinutes: 9 * 60,
    isDuration: false,
    min: 6 * 60,
    max: 14 * 60,
    step: 1,
  },
  {
    id: "clock_out",
    label: "退社時刻",
    defaultMinutes: 17 * 60,
    isDuration: false,
    min: 15 * 60,
    max: 23 * 60,
    step: 1,
  },
  {
    id: "break",
    label: "休憩時間",
    defaultMinutes: 60,
    isDuration: true,
    min: 0,
    max: 120,
    step: 1,
  },
];

export function minutesToDisplay(minutes: number, isDuration: boolean): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (isDuration) {
    return `${h}:${m.toString().padStart(2, "0")}`;
  }
  return `${h}:${m.toString().padStart(2, "0")}`;
}

export function correctionSummary(
  fieldLabel: string,
  before: string,
  after: string,
): string {
  return `${fieldLabel} ${before} → ${after}`;
}

/** 出社・退社・休憩から労働時間（分）を算出（モック用） */
export function calcWorkMinutes(
  clockInMin: number,
  clockOutMin: number,
  breakMin: number,
): number {
  return Math.max(0, clockOutMin - clockInMin - breakMin);
}

export function workMinutesToDisplay(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}:${m.toString().padStart(2, "0")}`;
}

export function workMinutesToDecimal(totalMinutes: number): number {
  return minutesToDecimalHours(totalMinutes);
}
