"use client";

import Link from "next/link";

import { EmployeeSalesEditor } from "@/components/admin/employee-sales-editor";
import {
  AdminShell,
  DataTable,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminSalesManagementDetail } from "@/lib/admin/types";
import { formatSalesYen } from "@/lib/sales/format";

function sourceLabel(source: AdminSalesManagementDetail["rows"][number]["source"]): string {
  switch (source) {
    case "kiosk":
      return "キオスク";
    case "admin":
      return "管理画面";
    default:
      return "シート同期";
  }
}

export function SalesDetailClient({
  employee,
  periodLabel,
  isOwner,
}: {
  employee: AdminSalesManagementDetail;
  periodLabel: string;
  isOwner: boolean;
}) {
  return (
    <AdminShell
      title={employee.fullName}
      description={`${employee.homeStoreName} · 締め期間 ${employee.periodStart} 〜 ${employee.periodEnd}`}
      periodLabel={periodLabel}
      actions={
        <Link href="/admin/sales">
          <Button variant="outline" size="sm">
            一覧へ戻る
          </Button>
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard
            label="直近の売上"
            value={
              employee.latestAmount != null
                ? formatSalesYen(employee.latestAmount)
                : "—"
            }
            sub={
              employee.latestCustomers != null
                ? `${employee.latestCustomers}客${
                    employee.latestSalesDateLabel
                      ? ` ${employee.latestSalesDateLabel}`
                      : ""
                  }`
                : undefined
            }
          />
          <StatCard
            label="締め期間累計"
            value={formatSalesYen(employee.periodAmount)}
            sub={`${employee.periodCustomers}客`}
          />
          <StatCard
            label="売上シート"
            value={employee.salesSpreadsheetId ? "設定済" : "未設定"}
            sub={
              employee.salesSpreadsheetId
                ? "編集時に C/D 列へ反映を試みます"
                : "従業員一覧で URL を設定してください"
            }
          />
        </div>

        {!employee.salesSpreadsheetId && (
          <SectionBlock title="売上シート未設定">
            <p className="text-sm text-muted-foreground">
              個人売上シート URL が未登録のため、Neon への保存のみ行われます。シート連携が必要な場合は
              <Link href="/admin/employees" className="mx-1 underline">
                従業員一覧
              </Link>
              から URL を設定してください。
            </p>
          </SectionBlock>
        )}

        {isOwner ? (
          <EmployeeSalesEditor
            employeeId={employee.id}
            periodLabel={periodLabel}
            periodStart={employee.periodStart}
            periodEnd={employee.periodEnd}
            rows={employee.rows}
          />
        ) : (
          <SectionBlock title={`締め期間の売上（${periodLabel}）`}>
            <DataTable
              headers={["日付", "売上", "客数", "入力元"]}
              rows={
                employee.rows.length > 0
                  ? employee.rows.map((row) => [
                      row.dateLabel,
                      formatSalesYen(row.amount),
                      `${row.customerCount}客`,
                      <Badge key={`${row.workDate}-source`} variant="outline">
                        {sourceLabel(row.source)}
                      </Badge>,
                    ])
                  : [["（データなし）", "—", "—", "—"]]
              }
            />
          </SectionBlock>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Neon 表示</Badge>
          {isOwner && (
            <Link href={`/admin/employees/${employee.id}`}>
              <Button variant="ghost" size="sm">
                スタッフ詳細へ
              </Button>
            </Link>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
