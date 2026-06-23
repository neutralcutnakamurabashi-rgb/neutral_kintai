import type { GasSheetRow } from "@/lib/sheets/types";
import { gasSheetRowToValues } from "@/lib/sheets/types";
import { getSheetsClient, getSpreadsheetId } from "@/lib/sheets/client";
import {
  gasSheetDataClearRange,
  GAS_SHEET_DATA_START_ROW,
} from "@/lib/sheets/layout";

async function ensureSheetTab(sheetName: string): Promise<void> {
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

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
): Promise<void> {
  await ensureSheetTab(sheetName);

  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: gasSheetDataClearRange(sheetName),
  });

  if (rows.length === 0) return;

  const values = rows.map((row) => gasSheetRowToValues(row));

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetName}!A${GAS_SHEET_DATA_START_ROW}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values },
  });
}

export type GasExportResult = {
  syncedEmployees: string[];
  skippedEmployees: string[];
};

export async function exportGasSheets(
  employees: Array<{
    id: string;
    fullName: string;
    gasSheetName: string | null;
    rows: GasSheetRow[];
  }>,
): Promise<GasExportResult> {
  const syncedEmployees: string[] = [];
  const skippedEmployees: string[] = [];

  for (const employee of employees) {
    if (!employee.gasSheetName) {
      skippedEmployees.push(employee.fullName);
      continue;
    }

    if (employee.rows.length === 0) {
      skippedEmployees.push(employee.fullName);
      continue;
    }

    await writeEmployeeGasSheet(employee.gasSheetName, employee.rows);
    syncedEmployees.push(employee.fullName);
  }

  return { syncedEmployees, skippedEmployees };
}
