"use server";

import { revalidatePath } from "next/cache";

import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { resolveSaleRequest } from "@/lib/admin/register-sale-requests";

export async function closeSaleRequest(id: string) {
  const access = await requireRegisterSaleAccess();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return;
  await resolveSaleRequest(id, access.userId, access.store?.id);
  revalidatePath("/admin/register-sales");
}
