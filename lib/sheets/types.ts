export type GasSheetRow = {
  dateLabel: string;
  clockIn: string;
  breakTime: string;
  clockOut: string;
  workHours: string;
  regularHours: string;
  overtimeHours: string;
  actualDecimal: number;
  /** I列: 時間内（30分単位・切り捨て） */
  regularDecimal: number;
  /** J列: 時間外（30分単位・切り捨て） */
  overtimeDecimal: number;
};

export const GAS_SHEET_HEADERS = [
  "日付",
  "出社",
  "休憩",
  "退社",
  "労働時間",
  "時間内",
  "時間外",
  "実働",
] as const;

export function gasSheetRowToValues(row: GasSheetRow): string[] {
  return [
    row.dateLabel,
    row.clockIn,
    row.breakTime,
    row.clockOut,
    row.workHours,
    row.regularHours,
    row.overtimeHours,
    String(row.actualDecimal),
  ];
}

/** I/J列: 30分単位の時間内・時間外（数値） */
export function gasSheetPayrollDecimalValues(
  row: GasSheetRow,
): (number | string)[] {
  return [
    row.regularDecimal,
    row.overtimeDecimal > 0 ? row.overtimeDecimal : "",
  ];
}
