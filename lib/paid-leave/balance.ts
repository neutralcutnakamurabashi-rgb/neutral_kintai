import { prisma } from "@/lib/prisma";

export async function sumPaidLeaveGrants(employeeId: string): Promise<number> {
  const result = await prisma.paidLeaveGrant.aggregate({
    where: { employeeId },
    _sum: { days: true },
  });
  return result._sum.days ?? 0;
}

export async function sumPaidLeaveUsage(employeeId: string): Promise<number> {
  const result = await prisma.paidLeave.aggregate({
    where: { employeeId },
    _sum: { days: true },
  });
  return result._sum.days ?? 0;
}

export async function sumPaidLeaveUsageInPeriod(
  employeeId: string,
  startDate: Date,
  endDate: Date,
): Promise<number> {
  const result = await prisma.paidLeave.aggregate({
    where: {
      employeeId,
      leaveDate: { gte: startDate, lte: endDate },
    },
    _sum: { days: true },
  });
  return result._sum.days ?? 0;
}

export async function computePaidLeaveBalance(
  employeeId: string,
): Promise<number> {
  const [granted, used] = await Promise.all([
    sumPaidLeaveGrants(employeeId),
    sumPaidLeaveUsage(employeeId),
  ]);
  return Math.round((granted - used) * 10) / 10;
}
