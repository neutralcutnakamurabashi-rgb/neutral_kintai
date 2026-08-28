import type { SessionUser } from "@/lib/auth/types";
import { hasAdminPermission, permissionDenied } from "@/lib/auth/permissions";
import { parseSpreadsheetIdInput } from "@/lib/sheets/spreadsheet-id";
import { prisma } from "@/lib/prisma";

export async function setGasSpreadsheetForPeriod(
  reviewer: SessionUser,
  monthlyCloseId: string,
  input: string,
): Promise<{ ok: true; spreadsheetId: string } | { ok: false; error: string; status: number }> {
  if (!(await hasAdminPermission(reviewer, "GAS_SPREADSHEET"))) {
    return permissionDenied("給与シートの設定");
  }

  const spreadsheetId = parseSpreadsheetIdInput(input);
  if (!spreadsheetId) {
    return {
      ok: false,
      error: "スプレッドシート URL または ID の形式が正しくありません",
      status: 400,
    };
  }

  const period = await prisma.monthlyClose.findUnique({
    where: { id: monthlyCloseId },
  });

  if (!period) {
    return { ok: false, error: "締め期間が見つかりません", status: 404 };
  }

  await prisma.monthlyClose.update({
    where: { id: monthlyCloseId },
    data: { gasSpreadsheetId: spreadsheetId },
  });

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "GAS_SPREADSHEET_SET",
      target: period.periodLabel,
      detail: spreadsheetId,
    },
  });

  return { ok: true, spreadsheetId };
}
