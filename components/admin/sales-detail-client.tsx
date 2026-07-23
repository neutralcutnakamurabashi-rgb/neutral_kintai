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
import { Button, buttonVariants } from "@/components/ui/button";
import type { AdminSalesManagementDetail } from "@/lib/admin/types";
import { formatSalesYen } from "@/lib/sales/format";
import { cn } from "@/lib/utils";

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
  isCurrentPeriod,
  prevHref,
  nextHref,
}: {
  employee: AdminSalesManagementDetail;
  periodLabel: string;
  isOwner: boolean;
  isCurrentPeriod: boolean;
  prevHref: string;
  nextHref: string | null;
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
        <div className="flex items-center gap-2">
          <Link
            href={prevHref}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            ← 前の期間
          </Link>
          <span className="text-sm font-medium tabular-nums">
            {periodLabel}
          </span>
          {nextHref ? (
            <Link
              href={nextHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              次の期間 →
            </Link>
          ) : (
            <span
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "pointer-events-none opacity-40",
              )}
            >
              次の期間 →
            </span>
          )}
        </div>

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

        {isOwner && isCurrentPeriod ? (
          <EmployeeSalesEditor
            employeeId={employee.id}
            periodLabel={periodLabel}
            periodStart={employee.periodStart}
            periodEnd={employee.periodEnd}
            rows={employee.rows}
          />
        ) : (
          <SectionBlock title={`締め期間の売上（${periodLabel}）`}>
            {isOwner && !isCurrentPeriod && (
              <p className="mb-2 text-xs text-muted-foreground">
                過去の期間は閲覧のみです。編集は現在の締め期間でのみ行えます。
              </p>
            )}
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
