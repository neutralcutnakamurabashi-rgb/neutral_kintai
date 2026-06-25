import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export const EMPLOYEE_ORDER_BY = [
  { sortOrder: "asc" },
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.EmployeeOrderByWithRelationInput[];

type PrismaTx = Pick<typeof prisma, "employee">;

export async function getNextEmployeeSortOrder(
  tx: PrismaTx = prisma,
): Promise<number> {
  const result = await tx.employee.aggregate({ _max: { sortOrder: true } });
  return (result._max.sortOrder ?? 0) + 10;
}

export async function moveEmployeeSortOrder(
  employeeId: string,
  direction: "up" | "down",
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const employees = await prisma.employee.findMany({
    orderBy: EMPLOYEE_ORDER_BY,
    select: { id: true },
  });

  const index = employees.findIndex((employee) => employee.id === employeeId);
  if (index === -1) {
    return { ok: false, error: "従業員が見つかりません", status: 404 };
  }

  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= employees.length) {
    return { ok: true };
  }

  const reordered = [...employees];
  [reordered[index], reordered[swapIndex]] = [
    reordered[swapIndex],
    reordered[index],
  ];

  await prisma.$transaction(
    reordered.map((employee, orderIndex) =>
      prisma.employee.update({
        where: { id: employee.id },
        data: { sortOrder: (orderIndex + 1) * 10 },
      }),
    ),
  );

  return { ok: true };
}
