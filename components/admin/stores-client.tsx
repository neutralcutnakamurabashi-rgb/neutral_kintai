"use client";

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
import type { AdminStore } from "@/lib/admin/types";

type FormState = {
  id: string;
  name: string;
  shortName: string;
  tabletLabel: string;
};

function emptyForm(): FormState {
  return { id: "", name: "", shortName: "", tabletLabel: "" };
}

function storeToForm(store: AdminStore): FormState {
  return {
    id: store.id,
    name: store.name,
    shortName: store.shortName,
    tabletLabel: store.tabletLabel ?? "",
  };
}

export function StoresClient({
  stores,
  periodLabel,
  isOwner,
}: {
  stores: AdminStore[];
  periodLabel: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"list" | "create" | "edit">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function openCreate() {
    setForm(emptyForm());
    setEditingId(null);
    setError(null);
    setMode("create");
  }

  function openEdit(store: AdminStore) {
    setForm(storeToForm(store));
    setEditingId(store.id);
    setError(null);
    setMode("edit");
  }

  function closeForm() {
    setMode("list");
    setEditingId(null);
    setError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const payload =
      mode === "create"
        ? {
            id: form.id,
            name: form.name,
            shortName: form.shortName,
            tabletLabel: form.tabletLabel || null,
          }
        : {
            name: form.name,
            shortName: form.shortName,
            tabletLabel: form.tabletLabel || null,
          };

    try {
      const res = await fetch(
        mode === "create"
          ? "/api/admin/stores"
          : `/api/admin/stores/${editingId}`,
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
      title="店舗管理"
      description="店舗マスタとタブレット端末の紐づけ"
      periodLabel={periodLabel}
      actions={
        isOwner ? (
          <Button size="sm" onClick={openCreate} disabled={mode !== "list"}>
            店舗を追加
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-8">
        {mode !== "list" && (
          <SectionBlock title={mode === "create" ? "店舗を追加" : "店舗を編集"}>
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                {mode === "create" && (
                  <label className="space-y-1 text-sm">
                    <span className="text-muted-foreground">
                      店舗ID（英小文字・数字）
                    </span>
                    <Input
                      value={form.id}
                      onChange={(e) => setForm({ ...form, id: e.target.value })}
                      placeholder="例: omiya"
                      required
                    />
                  </label>
                )}
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">店舗名</span>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">略称</span>
                  <Input
                    value={form.shortName}
                    onChange={(e) =>
                      setForm({ ...form, shortName: e.target.value })
                    }
                    required
                  />
                </label>
                <label className="space-y-1 text-sm sm:col-span-2">
                  <span className="text-muted-foreground">タブレット表示名</span>
                  <Input
                    value={form.tabletLabel}
                    onChange={(e) =>
                      setForm({ ...form, tabletLabel: e.target.value })
                    }
                    placeholder="例: 桜台店タブレット #1"
                  />
                </label>
              </div>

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

        <SectionBlock title="店舗一覧">
          <DataTable
            headers={["店舗名", "略称", "タブレット", ""]}
            rows={
              stores.length > 0
                ? stores.map((store) => [
                    store.name,
                    store.shortName,
                    store.tabletLabel ? (
                      <Badge key={store.id} variant="success">
                        {store.tabletLabel}
                      </Badge>
                    ) : (
                      "未設定"
                    ),
                    isOwner ? (
                      <Button
                        key={`${store.id}-edit`}
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(store)}
                      >
                        編集
                      </Button>
                    ) : (
                      ""
                    ),
                  ])
                : [["（データなし）", "—", "—", ""]]
            }
          />
        </SectionBlock>

        <SectionBlock title="キオスク設定">
          <div className="rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
            <ul className="space-y-2 text-muted-foreground">
              <li>・ 操作なし 60秒で画面ロック</li>
              <li>・ 打刻時に店舗を手動選択（複数店舗勤務対応）</li>
              <li>・ PIN は4桁（従業員マスタで管理）</li>
              <li>
                ・ タブレットURL:{" "}
                <code className="text-xs">/kiosk?storeId=店舗ID</code>
              </li>
            </ul>
          </div>
        </SectionBlock>
      </div>
    </AdminShell>
  );
}
