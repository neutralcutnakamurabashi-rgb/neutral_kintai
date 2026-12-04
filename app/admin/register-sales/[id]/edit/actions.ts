"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminSession } from "@/lib/admin/context";
import { parseRegisterSaleEdit, recordRegisterSaleEdit } from "@/lib/admin/register-sale-edit";
import { prisma } from "@/lib/prisma";
import { formatJstDateKey } from "@/lib/time/dates";

export async function saveRegisterSale(id: string, _previous: string | null, form: FormData) {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") redirect("/admin");
  const edit = parseRegisterSaleEdit(form);
  if (!edit) return "入力内容と修正理由を確認してください。";
  const result = await prisma.$transaction((tx) => recordRegisterSaleEdit(tx, id, session.userId, edit))
    .catch((error: unknown) => {
      console.error("Unable to save register sales correction", error instanceof Error ? error.name : "Unknown");
      return { error: "保存できませんでした。時間をおいて再試行してください。" };
    });
  if (!("updatedAt" in result) || !result.updatedAt) return result.error ?? "保存できませんでした。";
  const day = formatJstDateKey(result.updatedAt);
  revalidatePath("/admin/register-sales");
  redirect("/admin/register-sales?" + new URLSearchParams({ from: day, through: day, saved: "1" }));
}
