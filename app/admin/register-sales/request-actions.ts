"use server";

import { revalidatePath } from "next/cache";

import { requireRegisterSaleAccess } from "@/lib/admin/register-sale-access";
import { resolveSaleRequest } from "@/lib/admin/register-sale-requests";

export async function closeSaleRequest(id: string) {
  const access = await requireRegisterSaleAccess();
  await resolveSaleRequest(id, access.userId, { storeId: access.store?.id });
  revalidatePath("/admin/register-sales");
}
