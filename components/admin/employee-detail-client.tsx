"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AtSign,
  Calendar,
  CircleDot,
  Hash,
  MapPin,
  Phone,
  Sigma,
  Text,
  TrendingUp,
} from "lucide-react";

import {
  AdminShell,
  SectionBlock,
  StatCard,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { statusVariant } from "@/lib/attendance/status";
import type { AdminEmployeeDetail } from "@/lib/admin/types";
import { formatSalesYen } from "@/lib/sales/format";

type ProfileFormState = {
  nameKana: string;
  hireDate: string;
  birthDate: string;
  postalCode: string;
  address: string;
  phone: string;
  bloodType: string;
  myNumber: string;
  employmentInsuranceNumber: string;
  smallBusinessMutualAid: string;
};

function profileToForm(profile: AdminEmployeeDetail["profile"]): ProfileFormState {
  return {
    nameKana: profile.nameKana ?? "",
    hireDate: profile.hireDate ?? "",
    birthDate: profile.birthDate ?? "",
    postalCode: profile.postalCode ?? "",
    address: profile.address ?? "",
    phone: profile.phone ?? "",
    bloodType: profile.bloodType ?? "",
    myNumber: profile.myNumber ?? "",
    employmentInsuranceNumber: profile.employmentInsuranceNumber ?? "",
    smallBusinessMutualAid: profile.smallBusinessMutualAid ?? "",
  };
}

function employmentLabel(type: AdminEmployeeDetail["employmentType"]): string {
  return type === "hourly" ? "アルバイト" : "月給";
}

function roleLabel(role: AdminEmployeeDetail["role"]): string {
  switch (role) {
    case "owner":
      return "オーナー";
    case "manager":
      return "店長";
    default:
      return "従業員";
  }
}

function displayValue(value: string | null | undefined): string {
  if (!value) return "未入力";
  return value;
}

function ProfileRow({
  icon,
  label,
  value,
  highlight,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value?: React.ReactNode;
  highlight?: "yellow" | "blue";
  children?: React.ReactNode;
}) {
  const highlightClass =
    highlight === "yellow"
      ? "bg-amber-50 text-amber-950"
      : highlight === "blue"
        ? "bg-sky-50 text-sky-950"
        : "";

  return (
    <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3 last:border-0">
      <div className="mt-0.5 text-muted-foreground">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        {children ?? (
          <p
            className={`mt-0.5 text-sm ${value === "未入力" ? "text-muted-foreground" : ""} ${highlightClass ? `inline-block rounded px-1.5 py-0.5 ${highlightClass}` : ""}`}
          >
            {value}
          </p>
        )}
      </div>
    </div>
  );
}

export function EmployeeDetailClient({
  employee,
  periodLabel,
  actions,
}: {
  employee: AdminEmployeeDetail;
  periodLabel: string;
  actions?: React.ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileFormState>(() =>
    profileToForm(employee.profile),
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function startEdit() {
    setForm(profileToForm(employee.profile));
    setError(null);
    setEditing(true);
  }

  function cancelEdit() {
    setForm(profileToForm(employee.profile));
    setError(null);
    setEditing(false);
  }

  async function handleSave() {
    setLoading(true);
    setError(null);

    const payload = {
      nameKana: form.nameKana || null,
      hireDate: form.hireDate || null,
      birthDate: form.birthDate || null,
      postalCode: form.postalCode || null,
      address: form.address || null,
      phone: form.phone || null,
      bloodType: form.bloodType
        ? (form.bloodType as "A" | "B" | "O" | "AB")
        : null,
      myNumber: form.myNumber || null,
      employmentInsuranceNumber: form.employmentInsuranceNumber || null,
      smallBusinessMutualAid: form.smallBusinessMutualAid || null,
    };

    try {
      const res = await fetch(`/api/admin/employees/${employee.id}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        setError(data.error ?? "保存に失敗しました");
        return;
      }

      setEditing(false);
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  const profile = employee.profile;

  return (
    <AdminShell
      title={employee.fullName}
      description={`${employee.homeStoreName} / ${employmentLabel(employee.employmentType)}`}
      periodLabel={periodLabel}
      actions={
        <div className="flex items-center gap-2">
          {actions}
          {!editing ? (
            <Button size="sm" onClick={startEdit}>
              個人情報を編集
            </Button>
          ) : (
            <>
              <Button size="sm" onClick={handleSave} disabled={loading}>
                {loading ? "保存中…" : "保存"}
              </Button>
              <Button size="sm" variant="outline" onClick={cancelEdit}>
                キャンセル
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="本日の状態"
            value={employee.today.statusLabel}
            sub={employee.today.segment}
          />
          <StatCard
            label="開始時刻"
            value={employee.today.since}
            sub={employee.today.storeName}
          />
          <StatCard
            label="直近の売上"
            value={
              employee.sales.latestAmount != null
                ? formatSalesYen(employee.sales.latestAmount)
                : "—"
            }
            sub={
              employee.sales.latestCustomers != null
                ? `${employee.sales.latestCustomers}客${
                    employee.sales.latestSalesDateLabel
                      ? ` ${employee.sales.latestSalesDateLabel}`
                      : ""
                  }`
                : undefined
            }
          />
          <StatCard
            label="今月累計"
            value={formatSalesYen(employee.sales.periodAmount)}
            sub={`${employee.sales.periodCustomers}客`}
          />
        </div>

        <SectionBlock title="個人情報">
          {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            {editing ? (
              <div className="space-y-0">
                <ProfileRow icon={<Text className="size-4" />} label="ふりがな">
                  <Input
                    value={form.nameKana}
                    onChange={(e) =>
                      setForm({ ...form, nameKana: e.target.value })
                    }
                    placeholder="やじま まさみ"
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow icon={<Calendar className="size-4" />} label="入社日">
                  <Input
                    type="date"
                    value={form.hireDate}
                    onChange={(e) =>
                      setForm({ ...form, hireDate: e.target.value })
                    }
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow icon={<Text className="size-4" />} label="生年月日">
                  <Input
                    type="date"
                    value={form.birthDate}
                    onChange={(e) =>
                      setForm({ ...form, birthDate: e.target.value })
                    }
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow icon={<Text className="size-4" />} label="〒">
                  <Input
                    value={form.postalCode}
                    onChange={(e) =>
                      setForm({ ...form, postalCode: e.target.value })
                    }
                    placeholder="176-0023"
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow icon={<MapPin className="size-4" />} label="住所">
                  <Input
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow icon={<Phone className="size-4" />} label="TEL">
                  <Input
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    inputMode="tel"
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow
                  icon={<CircleDot className="size-4" />}
                  label="血液型"
                >
                  <select
                    className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.bloodType}
                    onChange={(e) =>
                      setForm({ ...form, bloodType: e.target.value })
                    }
                  >
                    <option value="">未選択</option>
                    <option value="A">A型</option>
                    <option value="B">B型</option>
                    <option value="O">O型</option>
                    <option value="AB">AB型</option>
                  </select>
                </ProfileRow>
                <ProfileRow icon={<Text className="size-4" />} label="マイナンバー">
                  <Input
                    value={form.myNumber}
                    onChange={(e) =>
                      setForm({ ...form, myNumber: e.target.value })
                    }
                    inputMode="numeric"
                    maxLength={12}
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow icon={<Text className="size-4" />} label="雇用保険">
                  <Input
                    value={form.employmentInsuranceNumber}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        employmentInsuranceNumber: e.target.value,
                      })
                    }
                    className="mt-1"
                  />
                </ProfileRow>
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="小規模企業共済"
                >
                  <Input
                    value={form.smallBusinessMutualAid}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        smallBusinessMutualAid: e.target.value,
                      })
                    }
                    className="mt-1"
                  />
                </ProfileRow>
              </div>
            ) : (
              <>
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="ふりがな"
                  value={displayValue(profile.nameKana)}
                />
                <ProfileRow
                  icon={<Calendar className="size-4" />}
                  label="入社日"
                  value={displayValue(profile.hireDateLabel)}
                />
                <ProfileRow
                  icon={<CircleDot className="size-4" />}
                  label="役職"
                  value={employmentLabel(employee.employmentType)}
                  highlight="yellow"
                />
                <ProfileRow
                  icon={<Sigma className="size-4" />}
                  label="在籍期間"
                  value={displayValue(employee.tenureLabel)}
                />
                <ProfileRow
                  icon={<TrendingUp className="size-4" />}
                  label="担当店舗"
                  value={employee.homeStoreName}
                />
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="〒"
                  value={displayValue(profile.postalCode)}
                />
                <ProfileRow
                  icon={<MapPin className="size-4" />}
                  label="住所"
                  value={displayValue(profile.address)}
                />
                <ProfileRow
                  icon={<Phone className="size-4" />}
                  label="TEL"
                  value={displayValue(profile.phone)}
                />
                <ProfileRow
                  icon={<AtSign className="size-4" />}
                  label="メールアドレス"
                  value={displayValue(employee.loginEmail)}
                />
                <ProfileRow
                  icon={<CircleDot className="size-4" />}
                  label="血液型"
                  value={
                    profile.bloodType ? `${profile.bloodType}型` : "未入力"
                  }
                  highlight={profile.bloodType ? "blue" : undefined}
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="時給"
                  value={
                    employee.hourlyRate
                      ? `¥${employee.hourlyRate.toLocaleString()}`
                      : "未入力"
                  }
                  highlight={employee.hourlyRate ? "yellow" : undefined}
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="月給"
                  value={
                    employee.monthlySalary
                      ? `¥${employee.monthlySalary.toLocaleString()}`
                      : "未入力"
                  }
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="残業単価"
                  value={
                    employee.overtimeRate
                      ? `¥${employee.overtimeRate.toLocaleString()}`
                      : "未入力"
                  }
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="健康保険"
                  value={`¥${employee.healthInsuranceYen.toLocaleString()}`}
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="厚生年金"
                  value={`¥${employee.pensionInsuranceYen.toLocaleString()}`}
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="雇用保険"
                  value={
                    employee.employmentInsuranceEnrolled ? "加入あり" : "未加入"
                  }
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="住民税"
                  value={`¥${employee.residentTaxYen.toLocaleString()}`}
                />
                <ProfileRow
                  icon={<Hash className="size-4" />}
                  label="扶養親族等"
                  value={`${employee.dependents}人`}
                />
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="マイナンバー"
                  value={displayValue(profile.myNumber)}
                />
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="小規模企業共済"
                  value={displayValue(profile.smallBusinessMutualAid)}
                />
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="生年月日"
                  value={displayValue(profile.birthDateLabel)}
                />
                <ProfileRow
                  icon={<Text className="size-4" />}
                  label="雇用保険番号"
                  value={displayValue(profile.employmentInsuranceNumber)}
                />
                <ProfileRow
                  icon={<CircleDot className="size-4" />}
                  label="ロール"
                  value={roleLabel(employee.role)}
                />
              </>
            )}
          </div>
        </SectionBlock>

        <SectionBlock title="関連機能">
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/sales/${employee.id}`}>
              <Button variant="outline" size="sm">
                売上管理
              </Button>
            </Link>
            <Link href={`/admin/daily?employeeId=${employee.id}`}>
              <Button variant="outline" size="sm">
                日次勤怠
              </Button>
            </Link>
            <Link href={`/admin/paid-leave?employeeId=${employee.id}`}>
              <Button variant="outline" size="sm">
                有給管理
              </Button>
            </Link>
            <Link href="/admin/monthly">
              <Button variant="outline" size="sm">
                月次勤怠
              </Button>
            </Link>
            <Link href="/admin/corrections">
              <Button variant="outline" size="sm">
                修正申請
              </Button>
            </Link>
            <Link href="/admin/audit">
              <Button variant="outline" size="sm">
                監査ログ
              </Button>
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            売上の編集は売上管理から行います。勤怠・有給の編集は従来どおり各メニューから行います。時給・月給・保険・PIN・売上シート URL は
            <Link href="/admin/employees" className="mx-1 underline">
              従業員一覧
            </Link>
            の編集フォームで変更できます。
          </p>
        </SectionBlock>

        <div className="flex items-center gap-2">
          <Badge variant={statusVariant(employee.today.status)}>
            {employee.today.statusLabel}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {employee.name}（キオスク表示名）
          </span>
        </div>
      </div>
    </AdminShell>
  );
}
