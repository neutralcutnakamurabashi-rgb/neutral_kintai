"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { parseRegisterSaleBackfill, recordRegisterSaleBackfill } from "@/lib/admin/register-sale-backfill";
import { prisma } from "@/lib/prisma";

export async function addRegisterSale(id: string, _previous: string | null, form: FormData) {
  const access = await requireRegisterSaleAccess();
  const input = parseRegisterSaleBackfill(form);
  if (!input) return "会計日・時刻・明細・追加理由を確認してください。";
  const result = await prisma.$transaction((tx) => recordRegisterSaleBackfill(tx, id, access.userId, input, access.store?.id))
    .catch((error: unknown) => {
      console.error("Unable to add a register sale", error instanceof Error ? error.name : "Unknown");
      return { error: "保存できませんでした。時間をおいて再試行してください。" };
    });
  if ("error" in result) return result.error;
  revalidatePath("/admin/register-sales");
  redirect("/admin/register-sales?" + new URLSearchParams({
    from: result.day, through: result.day, store: result.storeId, added: id,
  }));
}
