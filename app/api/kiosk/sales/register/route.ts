import { NextResponse } from "next/server";

import { verifyKioskEmployee } from "@/lib/kiosk/verify-employee";
import { pendingEmployeeSalesRequests, readEmployeeRegisterReceipts, requestRegisterSaleChange } from "@/lib/sales/kiosk-register-sales";
import { isSalesDate, usesRegisterSales } from "@/lib/sales/register-sales-cutover";
import { formatJstDateKey } from "@/lib/time/dates";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "入力が正しくありません。" }, { status: 400 });
  }
  const { employeeId, pin, day, saleId, reason } = body as Record<string, unknown>;
  if (typeof employeeId !== "string" || typeof pin !== "string" || !/^\d{4}$/.test(pin)
    || typeof day !== "string" || !isSalesDate(day) || day > formatJstDateKey(new Date())) {
    return NextResponse.json({ error: "入力が正しくありません。" }, { status: 400 });
  }
  try {
    const employee = await verifyKioskEmployee(employeeId, pin);
    if (!employee) return NextResponse.json({ error: "認証に失敗しました。" }, { status: 401 });
    if (!usesRegisterSales(day)) return NextResponse.json({ enabled: false });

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
    const requested = await pendingEmployeeSalesRequests(employee.id, receipts.map(({ id }) => id));
    return NextResponse.json({ enabled: true, receipts, requested });
  } catch {
    return NextResponse.json({ error: "売上情報を取得・送信できませんでした。時間をおいて再試行してください。" }, { status: 500 });
  }
}
