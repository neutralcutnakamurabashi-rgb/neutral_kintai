import type { EmploymentType, UserRole } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/types";
import { hashPassword } from "@/lib/auth/password";
import {
  adminRoleNeedsLogin,
  syncAdminUserForEmployee,
} from "@/lib/admin/user-account";
import {
  getNextEmployeeSortOrder,
  moveEmployeeSortOrder,
} from "@/lib/employee/sort-order";
import { prisma } from "@/lib/prisma";

export type EmployeeInput = {
  name: string;
  fullName: string;
  pin?: string;
  role: "employee" | "manager" | "owner";
  employmentType: "hourly" | "monthly";
  hourlyRate?: number | null;
  homeStoreId: string;
  gasSheetName?: string | null;
  salesSpreadsheetId?: string | null;
  loginEmail?: string | null;
  loginPassword?: string;
};

function toUserRole(role: EmployeeInput["role"]): UserRole {
  switch (role) {
    case "owner":
      return "OWNER";
    case "manager":
      return "MANAGER";
    default:
      return "EMPLOYEE";
  }
}

function toEmploymentType(type: EmployeeInput["employmentType"]): EmploymentType {
  return type === "hourly" ? "HOURLY" : "MONTHLY";
}

function validatePin(pin: string | undefined, required: boolean): string | null {
  if (!pin) {
    return required ? "PINは4桁で入力してください" : null;
  }
  if (!/^\d{4}$/.test(pin)) {
    return "PINは4桁の数字で入力してください";
  }
  return null;
}

export async function createEmployee(
  reviewer: SessionUser,
  input: EmployeeInput,
): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "従業員の追加はオーナーのみ実行できます", status: 403 };
  }

  const pinError = validatePin(input.pin, true);
  if (pinError) return { ok: false, error: pinError, status: 400 };

  const store = await prisma.store.findUnique({ where: { id: input.homeStoreId } });
  if (!store) {
    return { ok: false, error: "所属店舗が見つかりません", status: 400 };
  }

  const role = toUserRole(input.role);
  const pinHash = await hashPassword(input.pin!);

  try {
    const employee = await prisma.$transaction(async (tx) => {
      const sortOrder = await getNextEmployeeSortOrder(tx);
      const created = await tx.employee.create({
        data: {
          name: input.name.trim(),
          fullName: input.fullName.trim(),
          pinHash,
          role,
          employmentType: toEmploymentType(input.employmentType),
          hourlyRate:
            input.employmentType === "hourly" ? (input.hourlyRate ?? null) : null,
          homeStoreId: input.homeStoreId,
          gasSheetName: input.gasSheetName?.trim() || null,
          salesSpreadsheetId: input.salesSpreadsheetId?.trim() || null,
          sortOrder,
        },
      });

      const userSync = await syncAdminUserForEmployee(tx, {
        employeeId: created.id,
        role,
        homeStoreId: input.homeStoreId,
        loginEmail: input.loginEmail,
        loginPassword: input.loginPassword,
      });

      if (!userSync.ok) {
        throw new Error(userSync.error);
      }

      await tx.auditLog.create({
        data: {
          userId: reviewer.userId,
          actorName: reviewer.displayName,
          action: "EMPLOYEE_CREATED",
          target: created.fullName,
          detail: store.name,
        },
      });

      return created;
    });

    return { ok: true, id: employee.id };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "保存に失敗しました",
      status: 400,
    };
  }
}

export async function updateEmployee(
  reviewer: SessionUser,
  employeeId: string,
  input: EmployeeInput,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return { ok: false, error: "従業員の編集はオーナーのみ実行できます", status: 403 };
  }

  const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!existing) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const pinError = validatePin(input.pin, false);
  if (pinError) return { ok: false, error: pinError, status: 400 };

  const store = await prisma.store.findUnique({ where: { id: input.homeStoreId } });
  if (!store) {
    return { ok: false, error: "所属店舗が見つかりません", status: 400 };
  }

  const role = toUserRole(input.role);

  if (adminRoleNeedsLogin(role) && !input.loginEmail) {
    const linkedUser = await prisma.user.findUnique({
      where: { employeeId },
      select: { email: true },
    });
    if (!linkedUser) {
      return {
        ok: false,
        error: "店長・オーナーにはログインメールが必要です",
        status: 400,
      };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: employeeId },
        data: {
          name: input.name.trim(),
          fullName: input.fullName.trim(),
          ...(input.pin ? { pinHash: await hashPassword(input.pin) } : {}),
          role,
          employmentType: toEmploymentType(input.employmentType),
          hourlyRate:
            input.employmentType === "hourly" ? (input.hourlyRate ?? null) : null,
          homeStoreId: input.homeStoreId,
          gasSheetName: input.gasSheetName?.trim() || null,
          salesSpreadsheetId: input.salesSpreadsheetId?.trim() || null,
        },
      });

      const userSync = await syncAdminUserForEmployee(tx, {
        employeeId,
        role,
        homeStoreId: input.homeStoreId,
        loginEmail: input.loginEmail,
        loginPassword: input.loginPassword,
      });

      if (!userSync.ok) {
        throw new Error(userSync.error);
      }

      await tx.auditLog.create({
        data: {
          userId: reviewer.userId,
          actorName: reviewer.displayName,
          action: "EMPLOYEE_UPDATED",
          target: input.fullName.trim(),
          detail: store.name,
        },
      });
    });

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "保存に失敗しました",
      status: 400,
    };
  }
}

export async function reorderEmployee(
  reviewer: SessionUser,
  employeeId: string,
  direction: "up" | "down",
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (reviewer.role !== "OWNER") {
    return {
      ok: false,
      error: "表示順の変更はオーナーのみ実行できます",
      status: 403,
    };
  }

  const existing = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { fullName: true },
  });
  if (!existing) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const result = await moveEmployeeSortOrder(employeeId, direction);
  if (!result.ok) {
    return result;
  }

  await prisma.auditLog.create({
    data: {
      userId: reviewer.userId,
      actorName: reviewer.displayName,
      action: "EMPLOYEE_REORDERED",
      target: existing.fullName,
      detail: direction === "up" ? "上へ" : "下へ",
    },
  });

  return { ok: true };
}
