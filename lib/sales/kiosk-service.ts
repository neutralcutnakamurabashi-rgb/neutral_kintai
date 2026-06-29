import { verifyPin } from "@/lib/auth/password";
import { writeKioskSalesToSheet } from "@/lib/sales/sync-to-sheet";
import { formatJstDateKey, parseWorkDate } from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

export type KioskTodaySales = {
  amount: number;
  customerCount: number;
  workDateKey: string;
};

export type KioskSalesSubmitResult =
  | {
      ok: true;
      message: string;
      sales: KioskTodaySales;
      sheetSynced: boolean;
      sheetNote: string | null;
    }
  | { ok: false; error: string; status: number };

export async function getEmployeeTodaySales(
  employeeId: string,
  workDateKey = formatJstDateKey(new Date()),
): Promise<KioskTodaySales | null> {
  const record = await prisma.dailySales.findUnique({
    where: {
      employeeId_workDate: {
        employeeId,
        workDate: parseWorkDate(workDateKey),
      },
    },
    select: {
      amount: true,
      customerCount: true,
    },
  });

  if (!record) return null;

  return {
    amount: record.amount,
    customerCount: record.customerCount,
    workDateKey,
  };
}

export async function submitKioskDailySales(input: {
  employeeId: string;
  pin: string;
  amount: number;
  customerCount: number;
}): Promise<KioskSalesSubmitResult> {
  if (!input.employeeId || !input.pin || !/^\d{4}$/.test(input.pin)) {
    return { ok: false, error: "入力が正しくありません", status: 400 };
  }

  if (
    !Number.isInteger(input.amount) ||
    !Number.isInteger(input.customerCount) ||
    input.amount < 0 ||
    input.customerCount < 0
  ) {
    return { ok: false, error: "売上・客数は0以上の整数で入力してください", status: 400 };
  }

  if (input.amount === 0 && input.customerCount === 0) {
    return {
      ok: false,
      error: "売上または客数を入力してください",
      status: 400,
    };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: input.employeeId },
    select: {
      id: true,
      fullName: true,
      pinHash: true,
      isActive: true,
    },
  });

  if (!employee || !employee.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 401 };
  }

  const valid = await verifyPin(input.pin, employee.pinHash);
  if (!valid) {
    return { ok: false, error: "PINが正しくありません", status: 401 };
  }

  const workDateKey = formatJstDateKey(new Date());
  const computed = await buildEffectiveWorkSession(input.employeeId, workDateKey);
  if (!computed?.startedAt) {
    return {
      ok: false,
      error: "本日の出勤打刻がありません。先に出勤してください",
      status: 400,
    };
  }

  const workDate = parseWorkDate(workDateKey);
  const record = await prisma.dailySales.upsert({
    where: {
      employeeId_workDate: {
        employeeId: input.employeeId,
        workDate,
      },
    },
    create: {
      employeeId: input.employeeId,
      workDate,
      amount: input.amount,
      customerCount: input.customerCount,
      source: "KIOSK",
    },
    update: {
      amount: input.amount,
      customerCount: input.customerCount,
      source: "KIOSK",
    },
    select: {
      amount: true,
      customerCount: true,
    },
  });

  const sheetWrite = await writeKioskSalesToSheet(
    input.employeeId,
    record.amount,
    record.customerCount,
    workDateKey,
  );

  return {
    ok: true,
    message: `${employee.fullName} の売上を記録しました`,
    sales: {
      amount: record.amount,
      customerCount: record.customerCount,
      workDateKey,
    },
    sheetSynced: sheetWrite.synced,
    sheetNote: sheetWrite.sheetNote,
  };
}
