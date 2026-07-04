"use client";

import { useRouter } from "next/navigation";

import { AdminShell, SectionBlock } from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { SalesSyncButton } from "@/components/admin/sales-sync-button";
import type { AdminSalesManagementRow } from "@/lib/admin/types";
import { formatSalesYen } from "@/lib/sales/format";
import { cn } from "@/lib/utils";

export function SalesClient({
  periodLabel,
  periodStart,
  periodEnd,
  tabName,
  rows,
  isOwner,
}: {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  tabName: string;
  rows: AdminSalesManagementRow[];
  isOwner: boolean;
}) {
  const router = useRouter();

  function openEmployeeSales(employeeId: string) {
    router.push(`/admin/sales/${employeeId}`);
  }

  return (
    <AdminShell
      title="売上管理"
      description={`締め期間 ${periodStart} 〜 ${periodEnd} の売上を確認・編集します`}
      periodLabel={periodLabel}
      actions={
        <SalesSyncButton
          isOwner={isOwner}
          periodLabel={periodLabel}
          tabName={tabName}
        />
      }
    >
      <div className="space-y-6">
        <SectionBlock title="従業員を選択">
          <p className="text-xs text-muted-foreground">
            表示は Neon のデータです。個人売上シートを直した場合は、ダッシュボードまたはこの画面の「売上を同期」で取り込んでください。行をクリックすると売上詳細を開きます。
          </p>

          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    {["氏名", "店舗", "締め期間累計", "売上シート"].map(
                      (header) => (
                        <th
                          key={header}
                          className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground"
                        >
                          {header}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.length > 0 ? (
                    rows.map((row) => (
                      <tr
                        key={row.id}
                        tabIndex={0}
                        role="link"
                        aria-label={`${row.fullName}の売上を見る`}
                        className={cn(
                          "group cursor-pointer border-b border-border/60 last:border-0",
                          "hover:bg-muted/30 focus-visible:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                        )}
                        onClick={() => openEmployeeSales(row.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openEmployeeSales(row.id);
                          }
                        }}
                      >
                        <td className="px-4 py-2.5">
                          <span className="font-medium group-hover:underline">
                            {row.fullName}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">{row.homeStoreName}</td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.periodAmount > 0
                            ? `${formatSalesYen(row.periodAmount)}（${row.periodCustomers}客）`
                            : "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          {row.hasSalesSheet ? (
                            <Badge variant="secondary">設定済</Badge>
                          ) : (
                            <Badge variant="outline">未設定</Badge>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-2.5 text-muted-foreground"
                      >
                        （従業員なし）
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </SectionBlock>
      </div>
    </AdminShell>
  );
}
