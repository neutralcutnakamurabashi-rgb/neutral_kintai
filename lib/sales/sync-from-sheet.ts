import type { SessionUser } from "@/lib/auth/types";
import { employeeWhereForSession, getClosingPeriod } from "@/lib/admin/context";
import { hasSheetsCredentials } from "@/lib/sheets/client";
import { getSheetsClient } from "@/lib/sheets/client";
import { parseSpreadsheetIdInput } from "@/lib/sheets/spreadsheet-id";
import { parseSalesSheetRows } from "@/lib/sales/parse-rows";
import { buildSalesSheetTabName } from "@/lib/sales/tab-name";
import { parseWorkDate } from "@/lib/time/dates";
import { prisma } from "@/lib/prisma";

export type SalesSyncResult =
  | {
      ok: true;
      syncedEmployees: number;
      upsertedRows: number;
      skippedEmployees: number;
      messages: string[];
    }
  | { ok: false; error: string; status: number };

async function syncEmployeeSalesFromSheet(input: {
  employeeId: string;
  employeeName: string;
  spreadsheetId: string;
  tabName: string;
  periodStart: Date;
  periodEnd: Date;
}): Promise<{ upserted: number; error?: string }> {
  const sheets = getSheetsClient();
  const range = `'${input.tabName}'!B4:D50`;

  let values: unknown[][] = [];
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: input.spreadsheetId,
      range,
    });
    values = (response.data.values ?? []) as unknown[][];
  } catch (error) {
    const message = error instanceof Error ? error.message : "シート読み取り失敗";
    return { upserted: 0, error: `${input.employeeName}: ${message}` };
  }

  const rows = parseSalesSheetRows(values, input.periodStart, input.periodEnd);
  let upserted = 0;
  const syncedAt = new Date();

  for (const row of rows) {
    const workDate = parseWorkDate(row.workDateKey);
    const existing = await prisma.dailySales.findUnique({
      where: {
        employeeId_workDate: {
          employeeId: input.employeeId,
          workDate,
        },
      },
      select: { source: true },
    });

    if (existing && existing.source !== "SHEET") {
      continue;
    }
    await prisma.dailySales.upsert({
      where: {
        employeeId_workDate: {
          employeeId: input.employeeId,
          workDate,
        },
      },
      create: {
        employeeId: input.employeeId,
        workDate,
        amount: row.amount,
        customerCount: row.customerCount,
        source: "SHEET",
        syncedAt,
      },
      update: {
        amount: row.amount,
        customerCount: row.customerCount,
        source: "SHEET",
        syncedAt,
      },
    });
    upserted += 1;
  }

  return { upserted };
}

export async function syncSalesFromSheets(
  reviewer: SessionUser,
  employeeId?: string,
): Promise<SalesSyncResult> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "売上同期はオーナーのみ実行できます", status: 403 };
  }

  if (!hasSheetsCredentials()) {
    return {
      ok: false,
      error: "Google Sheets 認証が設定されていません",
      status: 503,
    };
  }

  const closingPeriod = await getClosingPeriod();
  if (!closingPeriod.id) {
    return { ok: false, error: "締め期間が設定されていません", status: 409 };
  }
  if (closingPeriod.status === "closed") {
    return {
      ok: false,
      error: "確定済みの期間は同期できません",
      status: 409,
    };
  }

  const tabName = buildSalesSheetTabName(closingPeriod.startDate);
  const employees = await prisma.employee.findMany({
    where: {
      ...employeeWhereForSession(reviewer),
      isActive: true,
      ...(employeeId ? { id: employeeId } : {}),
      salesSpreadsheetId: { not: null },
    },
    select: {
      id: true,
      fullName: true,
      salesSpreadsheetId: true,
    },
  });

  if (employees.length === 0) {
    return {
      ok: false,
      error: employeeId
        ? "売上シート URL が登録されていません"
        : "売上シート URL が登録された従業員がいません",
      status: 404,
    };
  }

  let syncedEmployees = 0;
  let upsertedRows = 0;
  let skippedEmployees = 0;
  const messages: string[] = [];

  for (const employee of employees) {
    const spreadsheetId = parseSpreadsheetIdInput(employee.salesSpreadsheetId ?? "");
    if (!spreadsheetId) {
      skippedEmployees += 1;
      messages.push(`${employee.fullName}: シート URL が不正です`);
      continue;
    }

    const result = await syncEmployeeSalesFromSheet({
      employeeId: employee.id,
      employeeName: employee.fullName,
      spreadsheetId,
      tabName,
      periodStart: closingPeriod.startDate,
      periodEnd: closingPeriod.endDate,
    });

    if (result.error) {
      skippedEmployees += 1;
      messages.push(result.error);
      continue;
    }

    syncedEmployees += 1;
    upsertedRows += result.upserted;
    messages.push(`${employee.fullName}: ${result.upserted}日分（${tabName}）`);
  }

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "SALES_SYNCED",
      target: tabName,
      detail: `${syncedEmployees}名 / ${upsertedRows}行`,
    },
  });

  return {
    ok: true,
    syncedEmployees,
    upsertedRows,
    skippedEmployees,
    messages,
  };
}
