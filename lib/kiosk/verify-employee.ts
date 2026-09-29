import { verifyPin } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";

export async function verifyKioskEmployee(employeeId: string, pin: string) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      name: true,
      fullName: true,
      pinHash: true,
      isActive: true,
      role: true,
    },
  });

  if (!employee || !employee.isActive) {
    return null;
  }

  const valid = await verifyPin(pin, employee.pinHash);
  if (!valid) return null;

  return employee;
}
