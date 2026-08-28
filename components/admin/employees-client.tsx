"use client";

import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  AdminShell,
  DataTable,
  SectionBlock,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminEmployee, AdminStore } from "@/lib/admin/types";

type FormState = {
  name: string;
  fullName: string;
  pin: string;
  role: AdminEmployee["role"];
  employmentType: AdminEmployee["employmentType"];
  hourlyRate: string;
  monthlySalary: string;
  overtimeRate: string;
  healthInsuranceYen: string;
  pensionInsuranceYen: string;
  employmentInsuranceEnrolled: boolean;
  residentTaxYen: string;
  dependents: string;
  homeStoreId: string;
  gasSheetName: string;
  salesSpreadsheetId: string;
  loginEmail: string;
  loginPassword: string;
};

function needsAdminLogin(role: AdminEmployee["role"]): boolean {
  return role === "manager" || role === "owner";
}

function emptyForm(stores: AdminStore[]): FormState {
  return {
    name: "",
    fullName: "",
    pin: "",
    role: "employee",
    employmentType: "hourly",
    hourlyRate: "",
    monthlySalary: "",
    overtimeRate: "",
    healthInsuranceYen: "",
    pensionInsuranceYen: "",
    employmentInsuranceEnrolled: false,
    residentTaxYen: "",
    dependents: "0",
    homeStoreId: stores[0]?.id ?? "",
    gasSheetName: "",
    salesSpreadsheetId: "",
    loginEmail: "",
    loginPassword: "",
  };
}

function employeeToForm(employee: AdminEmployee): FormState {
  return {
    name: employee.name,
    fullName: employee.fullName,
    pin: "",
    role: employee.role,
    employmentType: employee.employmentType,
    hourlyRate: employee.hourlyRate ? String(employee.hourlyRate) : "",
    monthlySalary: employee.monthlySalary ? String(employee.monthlySalary) : "",
    overtimeRate: employee.overtimeRate ? String(employee.overtimeRate) : "",
    healthInsuranceYen: employee.healthInsuranceYen
      ? String(employee.healthInsuranceYen)
      : "",
    pensionInsuranceYen: employee.pensionInsuranceYen
      ? String(employee.pensionInsuranceYen)
      : "",
    employmentInsuranceEnrolled: employee.employmentInsuranceEnrolled,
    residentTaxYen: employee.residentTaxYen
      ? String(employee.residentTaxYen)
      : "",
    dependents: String(employee.dependents ?? 0),
    homeStoreId: employee.homeStoreId,
    gasSheetName: employee.gasSheetName ?? "",
    salesSpreadsheetId: employee.salesSpreadsheetId ?? "",
    loginEmail: employee.loginEmail ?? "",
    loginPassword: "",
  };
}

export function EmployeesClient({
  employees,
  stores,
  periodLabel,
  isOwner,
}: {
  employees: AdminEmployee[];
  stores: AdminStore[];
  periodLabel: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"list" | "create" | "edit">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(stores));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  function openCreate() {
    setForm(emptyForm(stores));
    setEditingId(null);
    setError(null);
    setMode("create");
  }

  function openEdit(employee: AdminEmployee) {
    setForm(employeeToForm(employee));
    setEditingId(employee.id);
    setError(null);
    setMode("edit");
  }

  function closeForm() {
    setMode("list");
    setEditingId(null);
    setError(null);
  }

  async function handleReorder(
    employeeId: string,
    direction: "up" | "down",
  ) {
    setReorderingId(employeeId);
    setError(null);

    try {
      const res = await fetch(`/api/admin/employees/${employeeId}/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        setError(data.error ?? "表示順の変更に失敗しました");
        return;
      }

      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setReorderingId(null);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      name: form.name,
      fullName: form.fullName,
      pin: form.pin || undefined,
      role: form.role,
      employmentType: form.employmentType,
      hourlyRate:
        form.employmentType === "hourly" && form.hourlyRate
          ? Number(form.hourlyRate)
          : null,
      monthlySalary:
        form.employmentType === "monthly" && form.monthlySalary
          ? Number(form.monthlySalary)
          : null,
      overtimeRate: form.overtimeRate ? Number(form.overtimeRate) : null,
      healthInsuranceYen: form.healthInsuranceYen
        ? Number(form.healthInsuranceYen)
        : 0,
      pensionInsuranceYen: form.pensionInsuranceYen
        ? Number(form.pensionInsuranceYen)
        : 0,
      employmentInsuranceEnrolled: form.employmentInsuranceEnrolled,
      residentTaxYen: form.residentTaxYen ? Number(form.residentTaxYen) : 0,
      dependents: form.dependents ? Number(form.dependents) : 0,
      homeStoreId: form.homeStoreId,
      gasSheetName: form.gasSheetName || null,
      salesSpreadsheetId: form.salesSpreadsheetId || null,
      loginEmail: needsAdminLogin(form.role) ? form.loginEmail : null,
      loginPassword: form.loginPassword || undefined,
    };

    try {
      const res = await fetch(
        mode === "create"
          ? "/api/admin/employees"
          : `/api/admin/employees/${editingId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        setError(data.error ?? "保存に失敗しました");
        return;
      }

      closeForm();
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AdminShell
      title="従業員管理"
      description="PIN・雇用形態・所属店舗・時給・表示順の管理"
      periodLabel={periodLabel}
      actions={
        isOwner ? (
          <Button size="sm" onClick={openCreate} disabled={mode !== "list"}>
            従業員を追加
          </Button>
        ) : undefined
      }
    >
      {mode !== "list" && (
        <SectionBlock title={mode === "create" ? "従業員を追加" : "従業員を編集"}>
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">表示名（キオスク）</span>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">氏名</span>
                <Input
                  value={form.fullName}
                  onChange={(e) =>
                    setForm({ ...form, fullName: e.target.value })
                  }
                  required
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">
                  PIN（4桁）{mode === "edit" && " — 空欄なら変更なし"}
                </span>
                <Input
                  value={form.pin}
                  onChange={(e) => setForm({ ...form, pin: e.target.value })}
                  inputMode="numeric"
                  maxLength={4}
                  required={mode === "create"}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">GASシート名</span>
                <Input
                  value={form.gasSheetName}
                  onChange={(e) =>
                    setForm({ ...form, gasSheetName: e.target.value })
                  }
                  placeholder="例: 矢島"
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="text-muted-foreground">個人売上シート URL</span>
                <Input
                  value={form.salesSpreadsheetId}
                  onChange={(e) =>
                    setForm({ ...form, salesSpreadsheetId: e.target.value })
                  }
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">ロール</span>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.role}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      role: e.target.value as AdminEmployee["role"],
                    })
                  }
                >
                  <option value="employee">従業員</option>
                  <option value="manager">店長</option>
                  <option value="owner">オーナー</option>
                </select>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">雇用形態</span>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.employmentType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      employmentType: e.target
                        .value as AdminEmployee["employmentType"],
                    })
                  }
                >
                  <option value="hourly">時給制</option>
                  <option value="monthly">月給制</option>
                </select>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">時給（円）</span>
                <Input
                  type="number"
                  value={form.hourlyRate}
                  onChange={(e) =>
                    setForm({ ...form, hourlyRate: e.target.value })
                  }
                  disabled={form.employmentType !== "hourly"}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">月給（円）</span>
                <Input
                  type="number"
                  value={form.monthlySalary}
                  onChange={(e) =>
                    setForm({ ...form, monthlySalary: e.target.value })
                  }
                  disabled={form.employmentType !== "monthly"}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">残業単価（円）</span>
                <Input
                  type="number"
                  value={form.overtimeRate}
                  onChange={(e) =>
                    setForm({ ...form, overtimeRate: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">所属店舗</span>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.homeStoreId}
                  onChange={(e) =>
                    setForm({ ...form, homeStoreId: e.target.value })
                  }
                >
                  {stores.map((store) => (
                    <option key={store.id} value={store.id}>
                      {store.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-3 rounded-xl border border-border p-4">
              <p className="text-sm font-medium">給与マスタ</p>
              <p className="text-xs text-muted-foreground">
                健康保険・厚生年金・住民税は毎月の固定額。雇用保険は加入者だけ時間と連動して計算します。
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">健康保険料（円）</span>
                  <Input
                    type="number"
                    value={form.healthInsuranceYen}
                    onChange={(e) =>
                      setForm({ ...form, healthInsuranceYen: e.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">厚生年金（円）</span>
                  <Input
                    type="number"
                    value={form.pensionInsuranceYen}
                    onChange={(e) =>
                      setForm({ ...form, pensionInsuranceYen: e.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">住民税（円）</span>
                  <Input
                    type="number"
                    value={form.residentTaxYen}
                    onChange={(e) =>
                      setForm({ ...form, residentTaxYen: e.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">扶養親族等の数</span>
                  <Input
                    type="number"
                    min={0}
                    value={form.dependents}
                    onChange={(e) =>
                      setForm({ ...form, dependents: e.target.value })
                    }
                  />
                </label>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={form.employmentInsuranceEnrolled}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        employmentInsuranceEnrolled: e.target.checked,
                      })
                    }
                  />
                  雇用保険に加入している
                </label>
              </div>
            </div>

            {needsAdminLogin(form.role) && (
              <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <p className="text-sm font-medium">管理画面ログイン</p>
                <p className="text-xs text-muted-foreground">
                  店長・オーナーはこのメールとパスワードで /admin/login
                  からログインします。
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span className="text-muted-foreground">ログインメール</span>
                    <Input
                      type="email"
                      value={form.loginEmail}
                      onChange={(e) =>
                        setForm({ ...form, loginEmail: e.target.value })
                      }
                      required={mode === "create"}
                      placeholder="example@email.com"
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-muted-foreground">
                      パスワード{mode === "edit" && " — 空欄なら変更なし"}
                    </span>
                    <Input
                      type="password"
                      value={form.loginPassword}
                      onChange={(e) =>
                        setForm({ ...form, loginPassword: e.target.value })
                      }
                      required={mode === "create"}
                      minLength={8}
                      autoComplete="new-password"
                    />
                  </label>
                </div>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2">
              <Button type="submit" disabled={loading}>
                {loading ? "保存中…" : "保存"}
              </Button>
              <Button type="button" variant="outline" onClick={closeForm}>
                キャンセル
              </Button>
            </div>
          </form>
        </SectionBlock>
      )}

      <SectionBlock title="従業員一覧">
        {error && mode === "list" && (
          <p className="mb-3 text-sm text-destructive">{error}</p>
        )}
        <DataTable
          headers={[
            "表示順",
            "氏名",
            "ロール",
            "雇用形態",
            "所属店舗",
            "時給",
            "GAS",
            "管理ログイン",
            "PIN",
            "",
            "",
          ]}
          rows={
            employees.length > 0
              ? employees.map((employee, index) => [
                  isOwner ? (
                    <div
                      key={`${employee.id}-order`}
                      className="flex items-center gap-0.5"
                    >
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        disabled={
                          index === 0 ||
                          reorderingId !== null ||
                          mode !== "list"
                        }
                        onClick={() => handleReorder(employee.id, "up")}
                        aria-label={`${employee.fullName}を上へ`}
                      >
                        <ChevronUp className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        disabled={
                          index === employees.length - 1 ||
                          reorderingId !== null ||
                          mode !== "list"
                        }
                        onClick={() => handleReorder(employee.id, "down")}
                        aria-label={`${employee.fullName}を下へ`}
                      >
                        <ChevronDown className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    index + 1
                  ),
                  isOwner ? (
                    <Link
                      key={`${employee.id}-name`}
                      href={`/admin/employees/${employee.id}`}
                      className="font-medium hover:underline"
                    >
                      {employee.fullName}
                    </Link>
                  ) : (
                    employee.fullName
                  ),
                  <Badge key={`${employee.id}-role`} variant="outline">
                    {employee.role === "owner"
                      ? "オーナー"
                      : employee.role === "manager"
                        ? "店長"
                        : "従業員"}
                  </Badge>,
                  employee.employmentType === "hourly" ? "時給制" : "月給制",
                  employee.homeStoreName,
                  employee.hourlyRate
                    ? `¥${employee.hourlyRate.toLocaleString()}`
                    : "—",
                  employee.gasSheetName ?? "—",
                  employee.loginEmail ?? "—",
                  "••••",
                  isOwner ? (
                    <Button
                      key={`${employee.id}-edit`}
                      size="sm"
                      variant="ghost"
                      onClick={() => openEdit(employee)}
                    >
                      編集
                    </Button>
                  ) : (
                    ""
                  ),
                  isOwner ? (
                    <Link
                      key={`${employee.id}-detail`}
                      href={`/admin/employees/${employee.id}`}
                    >
                      <Button size="sm" variant="outline">
                        詳細
                      </Button>
                    </Link>
                  ) : (
                    ""
                  ),
                ])
              : [["—", "（データなし）", "—", "—", "—", "—", "—", "—", "—", "—", ""]]
          }
        />
      </SectionBlock>
    </AdminShell>
  );
}
