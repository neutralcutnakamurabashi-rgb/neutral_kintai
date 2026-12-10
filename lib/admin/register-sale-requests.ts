import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

const requestIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export async function getPendingSaleRequestReason(id: string, accountId: string, saleId: string) {
  if (!requestIdPattern.test(id)) return null;
  const [request] = await prisma.$queryRaw<{ id: string; reason: string }[]>`
    SELECT id, reason FROM neutral_register.sale_change_requests
    WHERE id = ${id}::uuid AND account_id = ${accountId} AND sale_id = ${saleId} AND resolved_at IS NULL
  `;
  return request ?? null;
}

export async function getPendingSaleRequests(storeId?: string) {
  return prisma.$queryRaw<{
    id: string; saleId: string; employeeName: string; reason: string; requestedAt: Date;
    registeredAt: Date; storeName: string; amount: number; status: string; timeKnown: boolean;
  }[]>`
    SELECT r.id, r.sale_id AS "saleId", e.name AS "employeeName", r.reason, r.requested_at AS "requestedAt",
      s.registered_at AS "registeredAt", COALESCE(s.sale_json->>'storeName',s.store_id) AS "storeName",
      (s.sale_json->'backfill'->>'timeKnown') IS DISTINCT FROM 'false' AS "timeKnown",
      (s.sale_json->>'total')::int AS amount, COALESCE(s.sale_json->>'status','active') AS status
    FROM neutral_register.sale_change_requests r
    JOIN neutral_register.sales s ON s.account_id = r.account_id AND s.id = r.sale_id
    JOIN public.employees e ON e.id = r.employee_id
    WHERE r.resolved_at IS NULL ${storeId ? Prisma.sql`AND s.store_id = ${storeId}` : Prisma.empty}
    ORDER BY r.requested_at, r.id
  `;
}

export async function resolveSaleRequest(
  id: string,
  actorId: string,
  { storeId, sale }: { storeId?: string; sale?: { accountId: string; id: string } },
  db: Prisma.TransactionClient = prisma,
) {
  if (!requestIdPattern.test(id)) return 0;
  return db.$executeRaw`
    UPDATE neutral_register.sale_change_requests r SET resolved_at = CURRENT_TIMESTAMP, resolved_by = ${actorId}
    FROM neutral_register.sales s
    WHERE r.id = ${id}::uuid AND r.resolved_at IS NULL AND s.account_id = r.account_id AND s.id = r.sale_id
      ${storeId ? Prisma.sql`AND s.store_id = ${storeId}` : Prisma.empty}
      ${sale ? Prisma.sql`AND r.account_id = ${sale.accountId} AND r.sale_id = ${sale.id}` : Prisma.empty}
  `;
}
