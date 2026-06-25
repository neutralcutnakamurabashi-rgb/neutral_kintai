import { NextResponse } from "next/server";

import type { KioskBootstrap, KioskEmployee, KioskStore } from "@/lib/kiosk/types";
import { EMPLOYEE_ORDER_BY } from "@/lib/employee/sort-order";
import { prisma } from "@/lib/prisma";

function toKioskStore(store: {
  id: string;
  name: string;
  shortName: string;
  tabletLabel: string | null;
}): KioskStore {
  return {
    id: store.id,
    name: store.name,
    shortName: store.shortName,
    tabletLabel: store.tabletLabel,
  };
}

function toKioskEmployee(employee: {
  id: string;
  name: string;
  fullName: string;
  homeStoreId: string;
}): KioskEmployee {
  return {
    id: employee.id,
    name: employee.name,
    fullName: employee.fullName,
    homeStoreId: employee.homeStoreId,
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedStoreId = searchParams.get("storeId");

    const [stores, employees] = await Promise.all([
      prisma.store.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          shortName: true,
          tabletLabel: true,
        },
      }),
      prisma.employee.findMany({
        where: { isActive: true },
        orderBy: EMPLOYEE_ORDER_BY,
        select: {
          id: true,
          name: true,
          fullName: true,
          homeStoreId: true,
        },
      }),
    ]);

    if (stores.length === 0) {
      return NextResponse.json(
        { error: "店舗データがありません" },
        { status: 404 },
      );
    }

    const currentStoreRaw = requestedStoreId
      ? (stores.find((store) => store.id === requestedStoreId) ?? null)
      : null;

    const payload: KioskBootstrap = {
      currentStore: currentStoreRaw ? toKioskStore(currentStoreRaw) : null,
      stores: stores.map(toKioskStore),
      employees: employees.map(toKioskEmployee),
    };

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      { error: "データの取得に失敗しました" },
      { status: 500 },
    );
  }
}
