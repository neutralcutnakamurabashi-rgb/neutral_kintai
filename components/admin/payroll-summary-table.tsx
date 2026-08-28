"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { PayrollRow } from "@/lib/payroll/queries";
import { formatHours, formatYen } from "@/lib/payroll/format";
import { PayrollSlip } from "@/components/admin/payroll-slip";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type EditableKey =
  | "allowanceYen"
  | "commissionYen"
  | "commuteYen"
  | "absenceDeductionYen";

function YenInput({
  value,
  disabled,
  onCommit,
}: {
  value: number;
  disabled: boolean;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  const display = focused ? draft : String(value);

  return (
    <Input
      type="number"
      min={0}
      step={1}
      disabled={disabled}
      value={display}
      className="h-8 w-24 bg-amber-50 text-right tabular-nums"
      onFocus={() => {
        setDraft(String(value));
        setFocused(true);
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setFocused(false);
        const next = Math.max(0, Math.trunc(Number(draft) || 0));
        if (next !== value) onCommit(next);
      }}
    />
  );
}

export function PayrollSummaryTable({
  rows,
  periodId,
  periodLabel,
  periodOpen,
  isOwner,
}: {
  rows: PayrollRow[];
  periodId: string;
  periodLabel: string;
  periodOpen: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(
    rows[0]?.employeeId ?? null,
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canEdit = isOwner && periodOpen;
  const selected = rows.find((row) => row.employeeId === selectedId) ?? rows[0];

  async function saveField(
    employeeId: string,
    key: EditableKey,
    value: number,
  ) {
    setSavingKey(`${employeeId}:${key}`);
    setError(null);
    try {
      const res = await fetch("/api/admin/payroll", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodId, employeeId, [key]: value }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "保存に失敗しました");
        return;
      }
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setSavingKey(null);
    }
  }

  const headers = [
    "従業員",
    "雇用",
    "時間内",
    "時間外",
    "基本給",
    "時間外手当",
    "各種手当",
    "歩合",
    "給与総額",
    "交通費",
    "雇用保険",
    "健康保険",
    "厚生年金",
    "住民税",
    "欠勤等減額",
    "控除合計",
    "所得税",
    "差引支給額",
  ];

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                {headers.map((header) => (
                  <th
                    key={header}
                    className="px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-muted-foreground"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const selectedRow = selectedId === row.employeeId;
                return (
                  <tr
                    key={row.employeeId}
                    className={cn(
                      "border-b border-border/60 last:border-0",
                      selectedRow ? "bg-primary/5" : "hover:bg-muted/20",
                    )}
                  >
                    <td className="px-3 py-2 whitespace-nowrap">
                      <button
                        type="button"
                        className={cn(
                          "font-medium hover:text-primary",
                          selectedRow && "text-primary",
                        )}
                        onClick={() => setSelectedId(row.employeeId)}
                      >
                        {row.employeeName}
                      </button>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {row.employmentType === "hourly" ? "アルバイト" : "正社員"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatHours(row.regularHours)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatHours(row.overtimeHours)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.basePayYen)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.overtimePayYen)}
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <YenInput
                          value={row.allowanceYen}
                          disabled={savingKey !== null}
                          onCommit={(value) =>
                            saveField(row.employeeId, "allowanceYen", value)
                          }
                        />
                      ) : (
                        <span className="tabular-nums">
                          {formatYen(row.allowanceYen)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <YenInput
                          value={row.commissionYen}
                          disabled={savingKey !== null}
                          onCommit={(value) =>
                            saveField(row.employeeId, "commissionYen", value)
                          }
                        />
                      ) : (
                        <span className="tabular-nums">
                          {formatYen(row.commissionYen)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      {formatYen(row.grossPayYen)}
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <YenInput
                          value={row.commuteYen}
                          disabled={savingKey !== null}
                          onCommit={(value) =>
                            saveField(row.employeeId, "commuteYen", value)
                          }
                        />
                      ) : (
                        <span className="tabular-nums">
                          {formatYen(row.commuteYen)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.employmentInsuranceYen)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.healthInsuranceYen)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.pensionInsuranceYen)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.residentTaxYen)}
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <YenInput
                          value={row.absenceDeductionYen}
                          disabled={savingKey !== null}
                          onCommit={(value) =>
                            saveField(
                              row.employeeId,
                              "absenceDeductionYen",
                              value,
                            )
                          }
                        />
                      ) : (
                        <span className="tabular-nums">
                          {formatYen(row.absenceDeductionYen)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.deductionTotalYen)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatYen(row.incomeTaxYen)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {formatYen(row.netPayYen)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {selected && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              名前をクリックすると明細を表示します。黄色い欄は手入力（手当・歩合・交通費・欠勤減額）です。
            </p>
            <a
              href={`/admin/payroll/slip?periodId=${periodId}&employeeId=${selected.employeeId}&print=1`}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              PDFを保存
            </a>
          </div>
          <PayrollSlip row={selected} periodLabel={periodLabel} />
        </div>
      )}
    </div>
  );
}
