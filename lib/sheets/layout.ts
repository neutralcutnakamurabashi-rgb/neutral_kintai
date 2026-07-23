/** 既存GAS給与シートのレイアウト（1行目=サマリー、2行目=見出し、3行目〜=日次） */
export const GAS_SHEET_SUMMARY_ROW = 1;
export const GAS_SHEET_HEADER_ROW = 2;
export const GAS_SHEET_DATA_START_ROW = 3;

/** 21日〜翌20日締めの最大日数 */
export const GAS_SHEET_MAX_DATA_ROWS = 31;
/** 合計行（I/J列の時間内・時間外合計） */
export const GAS_SHEET_TOTALS_ROW = 34;

export function gasSheetDataClearRange(sheetName: string): string {
  const endRow = GAS_SHEET_DATA_START_ROW + GAS_SHEET_MAX_DATA_ROWS - 1;
  return `${sheetName}!A${GAS_SHEET_DATA_START_ROW}:H${endRow}`;
}

export function gasSheetPayrollDecimalClearRange(sheetName: string): string {
  const endRow = GAS_SHEET_DATA_START_ROW + GAS_SHEET_MAX_DATA_ROWS - 1;
  return `${sheetName}!I${GAS_SHEET_DATA_START_ROW}:J${endRow}`;
}

export function gasSheetPayrollDecimalTotalsRange(sheetName: string): string {
  return `${sheetName}!I${GAS_SHEET_TOTALS_ROW}:J${GAS_SHEET_TOTALS_ROW}`;
}
