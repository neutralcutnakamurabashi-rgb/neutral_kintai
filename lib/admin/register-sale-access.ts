import { redirect } from "next/navigation";

import { requireAdminSession } from "@/lib/admin/context";
import { registerStores, type Choice } from "@/lib/admin/register-sales";
import { prisma } from "@/lib/prisma";

type RegisterSaleAccess = { userId: string } & (
  { role: "OWNER"; store: null } | { role: "MANAGER"; store: Choice }
);

export async function requireRegisterSaleAccess(): Promise<RegisterSaleAccess> {
  const session = await requireAdminSession();
  if (session.role === "OWNER") return { userId: session.userId, role: "OWNER", store: null };

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true, store: { select: { name: true, shortName: true } } },
  });
  const store = user?.store;
  if (user?.role !== "MANAGER" || !store) redirect("/admin");
  const matches = registerStores.filter(({ label }) => label === store.name || label.replace(/店$/, "") === store.shortName);
  if (matches.length !== 1) redirect("/admin");

  return { userId: session.userId, role: "MANAGER", store: matches[0] };
}
