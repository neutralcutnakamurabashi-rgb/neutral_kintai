import { NextResponse } from "next/server";

import { verifyPin } from "@/lib/auth/password";
import { findKioskOpenSession, findKioskOpenSessions } from "@/lib/kiosk/open-session";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeId?: string;
      pin?: string;
    };

    const employeeId = body.employeeId?.trim();
    const pin = body.pin;

    if (!employeeId || !pin || !/^\d{4}$/.test(pin)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        pinHash: true,
        isActive: true,
        role: true,
      },
    });

    if (!employee || !employee.isActive) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const valid = await verifyPin(pin, employee.pinHash);
    if (!valid) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const [openSession, openSessions] = await Promise.all([
      findKioskOpenSession(employeeId),
      findKioskOpenSessions(employeeId),
    ]);

    return NextResponse.json({ ok: true, openSession, openSessions });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
