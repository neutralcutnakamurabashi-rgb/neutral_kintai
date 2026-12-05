"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminSession } from "@/lib/admin/context";
import { parseRegisterSaleChange, recordRegisterSaleCancellation } from "@/lib/admin/register-sale-edit";
import { prisma } from "@/lib/prisma";
import { formatJstDateKey } from "@/lib/time/dates";

export async function cancelRegisterSale(id: string, _previous: string | null, form: FormData) {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") redirect("/admin");
  const change = parseRegisterSaleChange(form);
  if (!change) return "取消理由を入力し、もう一度お試しください。";

  const result = await prisma.$transaction((tx) => recordRegisterSaleCancellation(tx, id, session.userId, change))
    .catch((error: unknown) => {
      console.error("Unable to cancel register sale", error instanceof Error ? error.name : "Unknown");
      return { error: "会計を取り消せませんでした。時間をおいて再試行してください。" };
    });
  if ("error" in result) return result.error;

  const day = formatJstDateKey(result.registeredAt);
  revalidatePath("/admin/register-sales");
  redirect("/admin/register-sales?" + new URLSearchParams({ from: day, through: day, store: result.storeId, cancelled: "1" }));
}
