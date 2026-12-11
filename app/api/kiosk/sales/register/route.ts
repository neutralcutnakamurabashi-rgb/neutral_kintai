import { NextResponse } from "next/server";

import { getEmployeeRegisterSaleForEdit, parseEmployeeSaleEdit, recordEmployeeRegisterSaleEdit } from "@/lib/admin/register-sale-edit";
import { prisma } from "@/lib/prisma";
import { verifyKioskEmployee } from "@/lib/kiosk/verify-employee";
import { correctedEmployeeReceipts, pendingEmployeeSalesRequests, readEmployeeRegisterReceipts, requestRegisterSaleChange } from "@/lib/sales/kiosk-register-sales";
import { isSalesDate, usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { formatJstDateKey } from "@/lib/time/dates";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "入力が正しくありません。" }, { status: 400 });
  }
  const { employeeId, pin, day, saleId, reason, action, edit } = body as Record<string, unknown>;
  if (typeof employeeId !== "string" || typeof pin !== "string" || !/^\d{4}$/.test(pin)
    || typeof day !== "string" || !isSalesDate(day) || day > formatJstDateKey(new Date())) {
    return NextResponse.json({ error: "入力が正しくありません。" }, { status: 400 });
  }
  try {
    const employee = await verifyKioskEmployee(employeeId, pin);
    if (!employee) return NextResponse.json({ error: "認証に失敗しました。" }, { status: 401 });
    if (!usesRegisterSales(day)) return NextResponse.json({ enabled: false });

    if (action === "open-edit" || action === "save-edit") {
      if (typeof saleId !== "string" || day !== formatJstDateKey(new Date())) {
        return NextResponse.json({ error: "当日の会計のみ修正できます。修正依頼を送ってください。" }, { status: 403 });
      }
      const scope = { id: employee.id, day };
      if (action === "open-edit") {
        const model = await getEmployeeRegisterSaleForEdit(saleId, scope);
        return model ? NextResponse.json({ model }) : NextResponse.json({
          error: "この会計は直接修正できません。修正依頼を送ってください。",
        }, { status: 403 });
      }
      const change = parseEmployeeSaleEdit(edit);
      if (!change) return NextResponse.json({ error: "入力内容と修正理由を確認してください。" }, { status: 400 });
      const result = await prisma.$transaction((tx) => recordEmployeeRegisterSaleEdit(tx, saleId, scope, change));
      return result.error ? NextResponse.json({ error: result.error }, { status: result.status })
        : NextResponse.json({ saved: true });
    }

    if (saleId !== undefined || reason !== undefined) {
      if (typeof saleId !== "string" || !/^[0-9a-f-]{36}$/i.test(saleId)
        || typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
        return NextResponse.json({ error: "対象の会計と依頼内容を確認してください。" }, { status: 400 });
      }
      const requested = await requestRegisterSaleChange(employee.id, saleId, day, reason.trim());
      return requested ? NextResponse.json({ requested: true })
        : NextResponse.json({ error: "依頼できる会計が見つかりません。画面を開き直して確認してください。" }, { status: 404 });
    }

    const receipts = await readEmployeeRegisterReceipts(employee.id, day, day);
    const ids = receipts.map(({ id }) => id);
    const [requested, corrected] = await Promise.all([
      pendingEmployeeSalesRequests(employee.id, ids),
      correctedEmployeeReceipts(ids),
    ]);
    return NextResponse.json({ enabled: true, receipts, requested, corrected, canEdit: day === formatJstDateKey(new Date()) });
  } catch {
    return NextResponse.json({ error: "売上情報を取得・保存できませんでした。時間をおいて再試行してください。" }, { status: 500 });
  }
}
