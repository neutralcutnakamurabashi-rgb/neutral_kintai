"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import type { ManagerPermissionRow } from "@/lib/admin/permissions-service";
import {
  ADMIN_PERMISSION_META,
  type AdminPermission,
} from "@/lib/auth/permissions";
import { AdminShell, SectionBlock } from "@/components/layout/admin-shell";
import { cn } from "@/lib/utils";

function PermissionSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full p-0 transition-colors",
        checked ? "bg-primary" : "bg-muted-foreground/25",
        disabled && "opacity-50",
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}

export function PermissionsClient({
  managers,
  periodLabel,
}: {
  managers: ManagerPermissionRow[];
  periodLabel: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(managers);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle(
    userId: string,
    key: AdminPermission,
    enabled: boolean,
  ) {
    setPendingKey(`${userId}:${key}`);
    setError(null);

    const previous = rows;
    setRows((current) =>
      current.map((row) =>
        row.userId === userId
          ? { ...row, permissions: { ...row.permissions, [key]: enabled } }
          : row,
      ),
    );

    try {
      const res = await fetch("/api/admin/permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, key, enabled }),
      });
      const data = (await res.json()) as {
        error?: string;
        permissions?: ManagerPermissionRow["permissions"];
      };

      if (!res.ok) {
        setRows(previous);
        setError(data.error ?? "権限の更新に失敗しました");
        return;
      }

      if (data.permissions) {
        setRows((current) =>
          current.map((row) =>
            row.userId === userId
              ? { ...row, permissions: data.permissions! }
              : row,
          ),
        );
      }
      router.refresh();
    } catch {
      setRows(previous);
      setError("通信エラーが発生しました");
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <AdminShell
      title="権限設定"
      description="店長の月次確定・給与シート連携を切り替えます。初期値はすべてオンです。"
      periodLabel={periodLabel}
    >
      <SectionBlock title="店長">
        {error && (
          <p className="mb-3 text-sm text-destructive">{error}</p>
        )}
        {rows.length === 0 ? (
          <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">
            店長アカウントがありません。
          </p>
        ) : (
          <div className="space-y-4">
            {rows.map((manager) => (
              <section
                key={manager.userId}
                className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
              >
                <div className="border-b border-border px-4 py-3">
                  <p className="text-sm font-medium">{manager.displayName}</p>
                  <p className="text-xs text-muted-foreground">
                    {manager.storeName ? `${manager.storeName} · ` : ""}
                    {manager.email}
                  </p>
                </div>
                <div className="divide-y divide-border">
                  {ADMIN_PERMISSION_META.map((item) => {
                    const checked = manager.permissions[item.key];
                    const busy = pendingKey === `${manager.userId}:${item.key}`;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-medium">{item.label}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        </div>
                        <PermissionSwitch
                          checked={checked}
                          disabled={busy}
                          label={item.label}
                          onChange={(next) =>
                            handleToggle(manager.userId, item.key, next)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </SectionBlock>
    </AdminShell>
  );
}
