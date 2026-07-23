import type { GasSheetRow } from "@/lib/sheets/types";
import {
  gasSheetPayrollDecimalValues,
  gasSheetRowToValues,
} from "@/lib/sheets/types";
import { getSheetsClient } from "@/lib/sheets/client";
import {
  gasSheetDataClearRange,
  gasSheetPayrollDecimalClearRange,
  gasSheetPayrollDecimalTotalsRange,
  GAS_SHEET_DATA_START_ROW,
} from "@/lib/sheets/layout";

async function ensureSheetTab(
  sheetName: string,
  spreadsheetId: string,
): Promise<void> {
  const sheets = getSheetsClient();

  const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId });
  const exists = spreadsheet.data.sheets?.some(
    (sheet) => sheet.properties?.title === sheetName,
  );

  if (exists) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: { title: sheetName },
          },
        },
      ],
    },
  });
}

export async function writeEmployeeGasSheet(
  sheetName: string,
  rows: GasSheetRow[],
  spreadsheetId: string,
): Promise<void> {
  await ensureSheetTab(sheetName, spreadsheetId);

  const sheets = getSheetsClient();

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: gasSheetDataClearRange(sheetName),
  });
  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: gasSheetPayrollDecimalClearRange(sheetName),
  });
  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: gasSheetPayrollDecimalTotalsRange(sheetName),
  });

  if (rows.length === 0) return;

  const values = rows.map((row) => gasSheetRowToValues(row));
  const payrollDecimals = rows.map((row) => gasSheetPayrollDecimalValues(row));

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetName}!A${GAS_SHEET_DATA_START_ROW}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values },
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetName}!I${GAS_SHEET_DATA_START_ROW}`,
    valueInputOption: "RAW",
    requestBody: { values: payrollDecimals },
  });

  const regularTotal = rows.reduce((sum, row) => sum + row.regularDecimal, 0);
  const overtimeTotal = rows.reduce((sum, row) => sum + row.overtimeDecimal, 0);

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: gasSheetPayrollDecimalTotalsRange(sheetName),
    valueInputOption: "RAW",
    requestBody: {
      values: [[regularTotal, overtimeTotal]],
    },
  });
}

export type GasExportResult = {
  syncedEmployees: string[];
  skippedNoSheetName: string[];
  skippedNoRows: string[];
};

export type GasExportOutcome = "success" | "partial" | "no_targets";

export function evaluateGasExport(
  employees: Array<{
    fullName: string;
    gasSheetName: string | null;
    rows: GasSheetRow[];
  }>,
  result: GasExportResult,
): GasExportOutcome {
  const targets = employees.filter(
    (employee) => employee.gasSheetName && employee.rows.length > 0,
  );
  if (targets.length === 0) return "no_targets";

  const allSynced = targets.every((employee) =>
    result.syncedEmployees.includes(employee.fullName),
  );
  return allSynced ? "success" : "partial";
}

function formatGasExportDetail(result: GasExportResult): string {
  let detail = `GAS連携: ${result.syncedEmployees.length}名`;
  if (result.skippedNoSheetName.length > 0) {
    detail += `（GASシート名未設定: ${result.skippedNoSheetName.join("、")}）`;
  }
  if (result.skippedNoRows.length > 0) {
    detail += `（勤務データなし: ${result.skippedNoRows.join("、")}）`;
  }
  return detail;
}

export { formatGasExportDetail };

export async function exportGasSheets(
  employees: Array<{
    id: string;
    fullName: string;
    gasSheetName: string | null;
    rows: GasSheetRow[];
  }>,
  spreadsheetId: string,
): Promise<GasExportResult> {
  const syncedEmployees: string[] = [];
  const skippedNoSheetName: string[] = [];
  const skippedNoRows: string[] = [];

  for (const employee of employees) {
    if (!employee.gasSheetName) {
      skippedNoSheetName.push(employee.fullName);
      continue;
    }

    if (employee.rows.length === 0) {
      skippedNoRows.push(employee.fullName);
      continue;
    }

    await writeEmployeeGasSheet(employee.gasSheetName, employee.rows, spreadsheetId);
    syncedEmployees.push(employee.fullName);
  }

  return { syncedEmployees, skippedNoSheetName, skippedNoRows };
}
