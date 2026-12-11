"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { DataTable, SectionBlock } from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminDailySalesRow } from "@/lib/admin/types";
import { formatSalesYen, salesSourceLabel } from "@/lib/sales/format";
import { formatJstDateKey, parseWorkDate } from "@/lib/time/dates";

type EditState = {
  workDate: string;
  amount: string;
  customerCount: string;
};

export function EmployeeSalesEditor({
  employeeId,
  periodLabel,
  periodStart,
  periodEnd,
  registerCutover,
  rows,
}: {
  employeeId: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  registerCutover: string | null;
  rows: AdminDailySalesRow[];
}) {
  const router = useRouter();
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditState>({
    workDate: "",
    amount: "",
    customerCount: "",
  });
  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState<EditState>({
    workDate: "",
    amount: "",
    customerCount: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastManualDate = registerCutover && registerCutover <= periodEnd
    ? formatJstDateKey(new Date(parseWorkDate(registerCutover).getTime() - 86_400_000))
    : periodEnd;

  function startEdit(row: AdminDailySalesRow) {
    setAdding(false);
    setError(null);
    setNotice(null);
    setEditingDate(row.workDate);
    setEditForm({
      workDate: row.workDate,
      amount: String(row.amount),
      customerCount: String(row.customerCount),
    });
  }

  function startAdd() {
    setEditingDate(null);
    setError(null);
    setNotice(null);
    setAdding(true);
    setAddForm({ workDate: "", amount: "", customerCount: "" });
  }

  function cancel() {
    setEditingDate(null);
    setAdding(false);
    setError(null);
  }

  async function save(form: EditState, deleting = false) {
    setLoading(true);
    setError(null);
    setNotice(null);

    const payload = {
      workDate: form.workDate,
      amount: deleting ? 0 : Number(form.amount),
      customerCount: deleting ? 0 : Number(form.customerCount),
    };

    try {
      const res = await fetch(`/api/admin/employees/${employeeId}/sales`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        sheetNote?: string | null;
        sheetSynced?: boolean;
      };

      if (!res.ok) {
        setError(data.error ?? "保存に失敗しました");
        return;
      }

      if (data.sheetNote) {
        setNotice(`Neon に保存しました。${data.sheetNote}`);
      } else if (data.sheetSynced) {
        setNotice("Neon と個人売上シートの両方を更新しました");
      } else if (deleting) {
        setNotice("売上を削除しました");
      } else {
        setNotice("売上を更新しました");
      }

      setEditingDate(null);
      setAdding(false);
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SectionBlock title={`締め期間の売上（${periodLabel}）`}>
      <p className="mb-3 text-xs text-muted-foreground">
        レジ売上は会計から自動で集計されます。レジの訂正は売上登録履歴から行ってください。
      </p>

      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
      {notice && (
        <p className="mb-3 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      <DataTable
        headers={["日付", "売上", "客数", "入力元", ""]}
        rows={
          rows.length > 0
            ? rows.map((row) => {
                const register = row.source === "register" || row.source === "register_and_manual";
                const isEditing = !register && editingDate === row.workDate;

                if (isEditing) {
                  return [
                    row.dateLabel,
                    <Input
                      key={`${row.workDate}-amount`}
                      type="number"
                      min={0}
                      value={editForm.amount}
                      onChange={(e) =>
                        setEditForm({ ...editForm, amount: e.target.value })
                      }
                      className="h-8 w-28"
                    />,
                    <Input
                      key={`${row.workDate}-customers`}
                      type="number"
                      min={0}
                      value={editForm.customerCount}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          customerCount: e.target.value,
                        })
                      }
                      className="h-8 w-20"
                    />,
                    <Badge key={`${row.workDate}-source`} variant="outline">
                      {salesSourceLabel[row.source]}
                    </Badge>,
                    <div
                      key={`${row.workDate}-actions`}
                      className="flex gap-1"
                    >
                      <Button
                        size="sm"
                        disabled={loading}
                        onClick={() => save(editForm)}
                      >
                        保存
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={cancel}
                      >
                        取消
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={loading}
                        onClick={() => save(editForm, true)}
                      >
                        削除
                      </Button>
                    </div>,
                  ];
                }

                return [
                  row.dateLabel,
                  formatSalesYen(row.amount),
                  `${row.customerCount}客`,
                  <Badge key={`${row.workDate}-source`} variant="outline">
                    {salesSourceLabel[row.source]}
                  </Badge>,
                  register ? "" : <Button
                    key={`${row.workDate}-edit`}
                    size="sm"
                    variant="ghost"
                    disabled={loading || adding}
                    onClick={() => startEdit(row)}
                  >
                    編集
                  </Button>,
                ];
              })
            : [["（データなし）", "—", "—", "—", ""]]
        }
      />

      {adding && lastManualDate >= periodStart ? (
        <div className="mt-4 space-y-3 rounded-xl border bg-card p-4">
          <p className="text-sm font-medium">日付を追加</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">日付</span>
              <Input
                type="date"
                min={periodStart}
                max={lastManualDate}
                value={addForm.workDate}
                onChange={(e) =>
                  setAddForm({ ...addForm, workDate: e.target.value })
                }
                className="w-40"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">売上（円）</span>
              <Input
                type="number"
                min={0}
                value={addForm.amount}
                onChange={(e) =>
                  setAddForm({ ...addForm, amount: e.target.value })
                }
                className="w-32"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">客数</span>
              <Input
                type="number"
                min={0}
                value={addForm.customerCount}
                onChange={(e) =>
                  setAddForm({ ...addForm, customerCount: e.target.value })
                }
                className="w-24"
              />
            </label>
            <Button
              size="sm"
              disabled={loading || !addForm.workDate || addForm.workDate > lastManualDate}
              onClick={() => save(addForm)}
            >
              追加
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={cancel}
            >
              取消
            </Button>
          </div>
        </div>
      ) : lastManualDate >= periodStart && (
        <div className="mt-3">
          <Button
            size="sm"
            variant="outline"
            disabled={loading || editingDate !== null}
            onClick={startAdd}
          >
            日付を追加
          </Button>
        </div>
      )}

      <div className="mt-4 rounded-lg border border-border/80 bg-muted/30 p-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">データの優先順位</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>
            <strong>シート同期</strong>
            ：個人売上シートの値が Neon に取り込まれます（同期ボタン実行時）
          </li>
          <li>
            <strong>キオスク / 管理画面</strong>
            ：同期では上書きされません。アプリ側の値が優先されます
          </li>
          <li>
            管理画面で修正すると Neon を更新し、可能なら個人売上シートの C/D
            列も更新します
          </li>
        </ul>
      </div>
    </SectionBlock>
  );
}
