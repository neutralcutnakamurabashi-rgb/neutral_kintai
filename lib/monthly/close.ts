import type { SessionUser } from "@/lib/auth/types";
import type { ClosingPeriod } from "@/lib/admin/context";
import { getClosingPeriod } from "@/lib/admin/context";
import {
  aggregateEmployeeMonth,
  aggregateStoreSummaries,
} from "@/lib/monthly/aggregate";
import { buildEmployeeGasRows } from "@/lib/monthly/gas-rows";
import { exportGasSheets, formatGasExportDetail } from "@/lib/sheets/gas-export";
import { hasSheetsCredentials, resolveSpreadsheetId } from "@/lib/sheets/client";
import { nextClosingPeriod } from "@/lib/monthly/period";
import { prisma } from "@/lib/prisma";

export type CloseMonthlyResult =
  | {
      ok: true;
      message: string;
      gasSynced: boolean;
      gasDetail?: string;
    }
  | {
      ok: false;
      error: string;
      status: number;
    };

async function getOpenPeriod(): Promise<ClosingPeriod & { id: string }> {
  const period = await getClosingPeriod();
  if (!period.id) {
    throw new Error("締め期間が設定されていません");
  }
  if (period.status === "closed") {
    throw new Error("この期間はすでに確定済みです");
  }
  return { ...period, id: period.id };
}

export async function closeMonthlyPeriod(
  reviewer: SessionUser,
): Promise<CloseMonthlyResult> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "月次確定はオーナーのみ実行できます", status: 403 };
  }

  let period: ClosingPeriod & { id: string };
  try {
    period = await getOpenPeriod();
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "締め期間が不正です",
      status: 409,
    };
  }

  const pendingCorrections = await prisma.correction.count({
    where: { status: "PENDING" },
  });

  if (pendingCorrections > 0) {
    return {
      ok: false,
      error: `承認待ちの修正申請が${pendingCorrections}件あります。確定前に処理してください。`,
      status: 409,
    };
  }

  const employees = await prisma.employee.findMany({
    where: { isActive: true },
    select: {
      id: true,
      fullName: true,
      gasSheetName: true,
    },
    orderBy: { name: "asc" },
  });

  const monthlyAggregates = await Promise.all(
    employees.map((employee) => aggregateEmployeeMonth(employee.id, period)),
  );
  const storeAggregates = await aggregateStoreSummaries(period);

  const gasRowsByEmployee = await Promise.all(
    employees.map(async (employee) => ({
      ...employee,
      rows: await buildEmployeeGasRows(employee.id, period),
    })),
  );

  await prisma.$transaction(async (tx) => {
    await tx.monthlySummary.deleteMany({
      where: { monthlyCloseId: period.id },
    });
    await tx.storeSummary.deleteMany({
      where: { monthlyCloseId: period.id },
    });

    await tx.monthlySummary.createMany({
      data: monthlyAggregates
        .filter((item) => item.workingDays > 0 || item.paidLeaveDays > 0)
        .map((item) => ({
          monthlyCloseId: period.id,
          employeeId: item.employeeId,
          workingDays: item.workingDays,
          totalMinutes: item.totalMinutes,
          regularMinutes: item.regularMinutes,
          overtimeMinutes: item.overtimeMinutes,
          paidLeaveDays: item.paidLeaveDays,
        })),
    });

    if (storeAggregates.length > 0) {
      await tx.storeSummary.createMany({
        data: storeAggregates.map((item) => ({
          monthlyCloseId: period.id,
          employeeId: item.employeeId,
          storeId: item.storeId,
          workMinutes: item.workMinutes,
          moveMinutes: item.moveMinutes,
        })),
      });
    }

    await tx.monthlyClose.update({
      where: { id: period.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedById: reviewer.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "MONTHLY_CLOSED",
        target: period.label,
        detail: `${employees.length}名分を確定`,
      },
    });

    const next = nextClosingPeriod(period.endDate);
    await tx.monthlyClose.upsert({
      where: {
        startDate_endDate: {
          startDate: next.startDate,
          endDate: next.endDate,
        },
      },
      create: {
        periodLabel: next.label,
        startDate: next.startDate,
        endDate: next.endDate,
        status: "OPEN",
      },
      update: {
        periodLabel: next.label,
        status: "OPEN",
      },
    });
  });

  let gasSynced = false;
  let gasDetail = "Sheets 認証未設定のためスキップしました";

  if (!hasSheetsCredentials()) {
    // gasDetail already set
  } else if (!period.gasSpreadsheetId && !process.env.GOOGLE_SHEETS_SPREADSHEET_ID) {
    gasDetail = "給与シート URL 未登録のためスキップしました";
  } else {
    try {
      const spreadsheetId = resolveSpreadsheetId(period.gasSpreadsheetId);
      const exportResult = await exportGasSheets(gasRowsByEmployee, spreadsheetId);
      await prisma.monthlyClose.update({
        where: { id: period.id },
        data: { gasSyncedAt: new Date() },
      });

      gasSynced = exportResult.syncedEmployees.length > 0;
      gasDetail = formatGasExportDetail(exportResult);

      await prisma.auditLog.create({
        data: {
          userId: reviewer.userId,
          actorName: reviewer.displayName,
          action: "GAS_SYNCED",
          target: period.label,
          detail: gasDetail,
        },
      });
    } catch (error) {
      gasDetail =
        error instanceof Error
          ? `GAS連携失敗: ${error.message}`
          : "GAS連携に失敗しました";
    }
  }

  return {
    ok: true,
    message: `${period.label} を確定しました`,
    gasSynced,
    gasDetail,
  };
}
