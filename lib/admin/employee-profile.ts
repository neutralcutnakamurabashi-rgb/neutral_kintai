import type { BloodType, Prisma } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import { formatTenureLabel } from "@/lib/employee/tenure";
import { getEmployeeSalesSnapshots } from "@/lib/sales/queries";
import { statusLabel } from "@/lib/attendance/status";
import type { AttendanceStatus } from "@/lib/attendance/status";
import type { AdminEmployeeDetail, AdminEmployeeProfile } from "@/lib/admin/types";
import {
  formatJstDateKey,
  formatJstDateShort,
  formatJstTime,
  parseWorkDate,
} from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import { prisma } from "@/lib/prisma";

export type EmployeeProfileInput = {
  nameKana?: string | null;
  hireDate?: string | null;
  birthDate?: string | null;
  postalCode?: string | null;
  address?: string | null;
  phone?: string | null;
  bloodType?: "A" | "B" | "O" | "AB" | null;
  myNumber?: string | null;
  employmentInsuranceNumber?: string | null;
  smallBusinessMutualAid?: string | null;
};

const PROFILE_FIELD_LABELS: Record<keyof EmployeeProfileInput, string> = {
  nameKana: "ふりがな",
  hireDate: "入社日",
  birthDate: "生年月日",
  postalCode: "郵便番号",
  address: "住所",
  phone: "TEL",
  bloodType: "血液型",
  myNumber: "マイナンバー",
  employmentInsuranceNumber: "雇用保険",
  smallBusinessMutualAid: "小規模企業共済",
};

function mapRole(
  role: "EMPLOYEE" | "MANAGER" | "OWNER",
): AdminEmployeeDetail["role"] {
  switch (role) {
    case "OWNER":
      return "owner";
    case "MANAGER":
      return "manager";
    default:
      return "employee";
  }
}

function mapBloodType(type: BloodType | null): AdminEmployeeProfile["bloodType"] {
  if (!type) return null;
  return type;
}

function formatDateKey(date: Date | null): string | null {
  if (!date) return null;
  return formatJstDateKey(date);
}

function formatBirthDateLabel(dateKey: string | null): string | null {
  if (!dateKey) return null;
  const date = parseWorkDate(dateKey);
  return date.toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatHireDateLabel(dateKey: string | null): string | null {
  if (!dateKey) return null;
  const [year, month, day] = dateKey.split("-");
  return `${year}/${month}/${day}`;
}

function parseOptionalDate(
  value: string | null | undefined,
  fieldLabel: string,
): { ok: true; value: Date | null } | { ok: false; error: string } {
  if (value === undefined) {
    return { ok: true, value: undefined as unknown as Date | null };
  }
  if (value === null || value.trim() === "") {
    return { ok: true, value: null };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { ok: false, error: `${fieldLabel}は YYYY-MM-DD 形式で入力してください` };
  }
  return { ok: true, value: parseWorkDate(value) };
}

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function validateProfileInput(
  input: EmployeeProfileInput,
): { ok: true; data: Prisma.EmployeeUpdateInput } | { ok: false; error: string } {
  const data: Prisma.EmployeeUpdateInput = {};

  if (input.nameKana !== undefined) {
    data.nameKana = input.nameKana?.trim() || null;
  }

  if (input.hireDate !== undefined) {
    const parsed = parseOptionalDate(input.hireDate, "入社日");
    if (!parsed.ok) return parsed;
    data.hireDate = parsed.value;
  }

  if (input.birthDate !== undefined) {
    const parsed = parseOptionalDate(input.birthDate, "生年月日");
    if (!parsed.ok) return parsed;
    data.birthDate = parsed.value;
  }

  if (input.postalCode !== undefined) {
    const raw = input.postalCode?.trim() || null;
    if (raw) {
      const digits = normalizeDigits(raw);
      if (digits.length !== 7) {
        return { ok: false, error: "郵便番号は7桁で入力してください" };
      }
      data.postalCode = `${digits.slice(0, 3)}-${digits.slice(3)}`;
    } else {
      data.postalCode = null;
    }
  }

  if (input.address !== undefined) {
    data.address = input.address?.trim() || null;
  }

  if (input.phone !== undefined) {
    const raw = input.phone?.trim() || null;
    if (raw) {
      const digits = normalizeDigits(raw);
      if (digits.length < 10 || digits.length > 11) {
        return { ok: false, error: "電話番号は10〜11桁で入力してください" };
      }
      data.phone = digits;
    } else {
      data.phone = null;
    }
  }

  if (input.bloodType !== undefined) {
    if (input.bloodType === null) {
      data.bloodType = null;
    } else if (!["A", "B", "O", "AB"].includes(input.bloodType)) {
      return { ok: false, error: "血液型を選択してください" };
    } else {
      data.bloodType = input.bloodType;
    }
  }

  if (input.myNumber !== undefined) {
    const raw = input.myNumber?.trim() || null;
    if (raw) {
      const digits = normalizeDigits(raw);
      if (digits.length !== 12) {
        return { ok: false, error: "マイナンバーは12桁で入力してください" };
      }
      data.myNumber = digits;
    } else {
      data.myNumber = null;
    }
  }

  if (input.employmentInsuranceNumber !== undefined) {
    data.employmentInsuranceNumber =
      input.employmentInsuranceNumber?.trim() || null;
  }

  if (input.smallBusinessMutualAid !== undefined) {
    data.smallBusinessMutualAid =
      input.smallBusinessMutualAid?.trim() || null;
  }

  return { ok: true, data };
}

function profileFromEmployee(employee: {
  nameKana: string | null;
  hireDate: Date | null;
  birthDate: Date | null;
  postalCode: string | null;
  address: string | null;
  phone: string | null;
  bloodType: BloodType | null;
  myNumber: string | null;
  employmentInsuranceNumber: string | null;
  smallBusinessMutualAid: string | null;
}): AdminEmployeeProfile {
  const hireDate = formatDateKey(employee.hireDate);
  const birthDate = formatDateKey(employee.birthDate);

  return {
    nameKana: employee.nameKana,
    hireDate,
    birthDate,
    postalCode: employee.postalCode,
    address: employee.address,
    phone: employee.phone,
    bloodType: mapBloodType(employee.bloodType),
    myNumber: employee.myNumber,
    employmentInsuranceNumber: employee.employmentInsuranceNumber,
    smallBusinessMutualAid: employee.smallBusinessMutualAid,
    hireDateLabel: formatHireDateLabel(hireDate),
    birthDateLabel: formatBirthDateLabel(birthDate),
  };
}

export async function getEmployeeDetail(
  employeeId: string,
): Promise<AdminEmployeeDetail | null> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      homeStore: { select: { id: true, name: true } },
      user: { select: { email: true } },
    },
  });

  if (!employee || !employee.isActive) {
    return null;
  }

  const todayKey = formatJstDateKey(new Date());
  const [paidLeaveToday, salesSnapshots] = await Promise.all([
    prisma.paidLeave.findFirst({
      where: {
        employeeId,
        leaveDate: parseWorkDate(todayKey),
      },
      select: { id: true },
    }),
    getEmployeeSalesSnapshots([employeeId], todayKey),
  ]);

  let todayStatus: AttendanceStatus = "off";
  let since = "—";
  let segment = "未出勤";
  let storeName = employee.homeStore.name;

  if (paidLeaveToday) {
    todayStatus = "paid_leave";
    segment = "有給";
  } else {
    const computed = await buildEffectiveWorkSession(employeeId, todayKey);
    if (computed?.startedAt) {
      todayStatus = computed.status as AttendanceStatus;
      since = formatJstTime(computed.startedAt);
      const activeStoreId = computed.activeStoreId ?? employee.homeStoreId;
      if (activeStoreId !== employee.homeStoreId) {
        const store = await prisma.store.findUnique({
          where: { id: activeStoreId },
          select: { name: true },
        });
        storeName = store?.name ?? employee.homeStore.name;
      }
      segment =
        computed.status === "off" && computed.endedAt
          ? `${storeName.replace("店", "")} 退勤済`
          : computed.segmentSummary;
    }
  }

  const sales = salesSnapshots.get(employeeId);

  return {
    id: employee.id,
    name: employee.name,
    fullName: employee.fullName,
    role: mapRole(employee.role),
    employmentType:
      employee.employmentType === "HOURLY" ? "hourly" : "monthly",
    hourlyRate: employee.hourlyRate,
    monthlySalary: employee.monthlySalary,
    overtimeRate: employee.overtimeRate,
    healthInsuranceYen: employee.healthInsuranceYen,
    pensionInsuranceYen: employee.pensionInsuranceYen,
    employmentInsuranceEnrolled: employee.employmentInsuranceEnrolled,
    residentTaxYen: employee.residentTaxYen,
    dependents: employee.dependents,
    homeStoreId: employee.homeStoreId,
    homeStoreName: employee.homeStore.name,
    loginEmail: employee.user?.email ?? null,
    gasSheetName: employee.gasSheetName,
    salesSpreadsheetId: employee.salesSpreadsheetId,
    profile: profileFromEmployee(employee),
    tenureLabel: employee.hireDate
      ? formatTenureLabel(employee.hireDate)
      : null,
    today: {
      status: todayStatus,
      statusLabel: statusLabel(todayStatus),
      since,
      segment,
      storeName,
    },
    sales: {
      latestAmount: sales?.latestAmount ?? null,
      latestCustomers: sales?.latestCustomerCount ?? null,
      latestSalesDateLabel: sales?.latestDateKey
        ? formatJstDateShort(sales.latestDateKey)
        : null,
      periodAmount: sales?.periodAmount ?? 0,
      periodCustomers: sales?.periodCustomerCount ?? 0,
    },
  };
}

export async function updateEmployeeProfile(
  reviewer: SessionUser,
  employeeId: string,
  input: EmployeeProfileInput,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "個人情報の編集はオーナーのみ実行できます",
      status: 403,
    };
  }

  const existing = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      fullName: true,
      isActive: true,
      nameKana: true,
      hireDate: true,
      birthDate: true,
      postalCode: true,
      address: true,
      phone: true,
      bloodType: true,
      myNumber: true,
      employmentInsuranceNumber: true,
      smallBusinessMutualAid: true,
    },
  });

  if (!existing || !existing.isActive) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const validated = validateProfileInput(input);
  if (!validated.ok) {
    return { ok: false, error: validated.error, status: 400 };
  }

  const changedFields: string[] = [];
  const profileKeys: (keyof EmployeeProfileInput)[] = [
    "nameKana",
    "hireDate",
    "birthDate",
    "postalCode",
    "address",
    "phone",
    "bloodType",
    "myNumber",
    "employmentInsuranceNumber",
    "smallBusinessMutualAid",
  ];

  for (const key of profileKeys) {
    if (!(key in validated.data)) continue;
    const previous = existing[key];
    const nextValue = validated.data[key as keyof Prisma.EmployeeUpdateInput];
    const previousComparable =
      previous instanceof Date ? formatDateKey(previous) : previous;
    const nextComparable =
      nextValue instanceof Date ? formatDateKey(nextValue) : nextValue;
    if (previousComparable !== nextComparable) {
      changedFields.push(PROFILE_FIELD_LABELS[key]);
    }
  }

  if (changedFields.length === 0) {
    return { ok: true };
  }

  const sensitiveLabels = new Set([
    "住所",
    "TEL",
    "マイナンバー",
    "雇用保険",
    "小規模企業共済",
  ]);
  const detail = changedFields
    .map((field) =>
      sensitiveLabels.has(field) ? `${field}を変更` : field,
    )
    .join(", ");

  await prisma.$transaction(async (tx) => {
    await tx.employee.update({
      where: { id: employeeId },
      data: validated.data,
    });

    await tx.auditLog.create({
      data: {
        userId: reviewer.userId,
        actorName: reviewer.displayName,
        action: "EMPLOYEE_PROFILE_UPDATED",
        target: existing.fullName,
        detail,
      },
    });
  });

  return { ok: true };
}
