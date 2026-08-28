import { NextResponse } from "next/server";

import { getClosingPeriod, getClosingPeriodById } from "@/lib/admin/context";
import { getSession } from "@/lib/auth/session";
import { updatePayrollInputs } from "@/lib/payroll/service";

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }

  const body = (await request.json()) as {
    periodId?: string;
    employeeId?: string;
    allowanceYen?: number;
    commissionYen?: number;
    commuteYen?: number;
    absenceDeductionYen?: number;
  };

  if (!body.employeeId) {
    return NextResponse.json({ error: "従業員が指定されていません" }, { status: 400 });
  }

  const period = body.periodId
    ? await getClosingPeriodById(body.periodId)
    : await getClosingPeriod();

  if (!period) {
    return NextResponse.json({ error: "締め期間が見つかりません" }, { status: 404 });
  }

  const result = await updatePayrollInputs(session, period, body.employeeId, {
    allowanceYen: body.allowanceYen,
    commissionYen: body.commissionYen,
    commuteYen: body.commuteYen,
    absenceDeductionYen: body.absenceDeductionYen,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ message: "給与の手入力を保存しました" });
}
