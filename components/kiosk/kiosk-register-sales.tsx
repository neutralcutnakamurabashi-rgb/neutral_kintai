"use client";

import { useEffect, useState, type FormEvent } from "react";

import type { EmployeeSaleEdit, EmployeeSaleEditModel } from "@/lib/admin/register-sale-edit";
import { formatSalesYen } from "@/lib/sales/format";
import type { KioskRegisterReceipt } from "@/lib/sales/kiosk-register-sales";
import { formatJstDateLabel, formatJstTime } from "@/lib/time/dates";

const endpoint = "/api/kiosk/sales/register";
type SalesData = { receipts: KioskRegisterReceipt[]; requested: string[]; corrected: string[]; canEdit: boolean };
type Selected = { id: string; mode: "edit" | "request" };
const fieldClass = "mt-1 block w-full rounded-lg border bg-background p-2";

function EmployeeSaleEditForm({ model, saving, onSave }: {
  model: EmployeeSaleEditModel;
  saving: boolean;
  onSave: (edit: EmployeeSaleEdit) => Promise<void>;
}) {
  const [payment, setPayment] = useState(model.payment);
  const [reason, setReason] = useState("");
  const [customers, setCustomers] = useState(() => model.customers.map(({ index, ...customer }) => ({ ...customer, key: index })));
  const [nextKey, setNextKey] = useState(-1);

  function setCustomer(key: number, fields: Partial<Omit<EmployeeSaleEdit["customers"][number], "index">>) {
    setCustomers((current) => current.map((customer) => customer.key === key ? { ...customer, ...fields } : customer));
  }

  return (
    <form className="mt-3 space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (saving || !reason.trim()) return;
      void onSave({
        reason,
        payment,
        revision: model.revision,
        customers: customers.map(({ key, ...customer }) => ({ ...customer, index: key < 0 ? null : key })),
      });
    }}>
      <fieldset className="space-y-3 text-sm" disabled={saving}>
        {model.canEditPayment ? <label className="block">決済方法
          <select className={fieldClass} value={payment} onChange={(event) => setPayment(event.target.value)}>
            {model.fields.payments.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label> : <p className="text-muted-foreground">共同会計の決済方法の変更は「修正を依頼」から送れます。</p>}
        {customers.map((customer, index) => (
          <fieldset key={customer.key} className="grid grid-cols-2 gap-2 rounded-lg border p-2">
            <legend className="px-1">担当明細 {index + 1}</legend>
            {([
              ["menuId", "メニュー", model.fields.menus],
              ["gender", "性別", model.fields.genders],
              ["age", "年代", model.fields.ages],
            ] as const).map(([field, label, choices]) => (
              <label key={field}>{label}
                <select required className={fieldClass} value={customer[field]}
                  onChange={(event) => setCustomer(customer.key, { [field]: event.target.value })}>
                  <option value="">選択</option>
                  {choices.map(({ id, label: choice }) => <option key={id} value={id}>{choice}</option>)}
                </select>
              </label>
            ))}
            <label>追加メニュー数
              <input required className={fieldClass} type="number" min={0} step={1}
                value={Number.isNaN(customer.extraCount) ? "" : customer.extraCount}
                onChange={(event) => setCustomer(customer.key, { extraCount: event.target.valueAsNumber })} />
            </label>
            {customers.length > 1 && <button type="button" className="col-span-2 min-h-10 justify-self-end rounded-lg border px-3"
              onClick={() => setCustomers((current) => current.filter(({ key }) => key !== customer.key))}>この明細を削除</button>}
          </fieldset>
        ))}
        {!!model.customers.length && <button type="button" className="min-h-10 rounded-lg border px-3" onClick={() => {
          setCustomers((current) => [...current, { key: nextKey, menuId: "", gender: "", age: "", extraCount: 0 }]);
          setNextKey(nextKey - 1);
        }}>担当明細を追加</button>}
        <label className="block">修正理由
          <textarea className={fieldClass} rows={2} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <button type="submit" disabled={!reason.trim()} className="min-h-10 rounded-lg bg-primary px-3 text-primary-foreground disabled:opacity-50">
          {saving ? "保存中…" : "修正を保存"}
        </button>
      </fieldset>
    </form>
  );
}

export function KioskRegisterSales({ employeeId, pin, day, onSavingChange }: {
  employeeId: string; pin: string; day: string; onSavingChange: (saving: boolean) => void;
}) {
  const [data, setData] = useState<SalesData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [model, setModel] = useState<EmployeeSaleEditModel | null>(null);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ employeeId, pin, day }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok || result.enabled !== true) throw new Error();
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setLoadError("売上を取得できませんでした。退勤はできます。");
      }
    };
    void load();
    return () => controller.abort();
  }, [employeeId, pin, day, attempt]);

  async function send(body: Record<string, unknown>) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId, pin, day, ...body }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "通信に失敗しました。");
    return result;
  }

  async function select(id: string, mode: Selected["mode"]) {
    const same = selected?.id === id && selected.mode === mode;
    setSelected(same ? null : { id, mode });
    setReason("");
    setModel(null);
    setFeedback(null);
    if (same || mode === "request") return;
    setSending(true);
    try {
      const result = await send({ action: "open-edit", saleId: id });
      if (!result.model) throw new Error("会計を取得できませんでした。");
      setModel(result.model);
    } catch (error) {
      setSelected(null);
      setFeedback({ error: true, text: error instanceof Error ? error.message : "会計を取得できませんでした。" });
    } finally {
      setSending(false);
    }
  }

  async function saveEdit(edit: EmployeeSaleEdit) {
    if (!selected || sending) return;
    setSending(true);
    onSavingChange(true);
    setFeedback(null);
    try {
      const result = await send({ action: "save-edit", saleId: selected.id, edit });
      if (result.saved !== true) throw new Error("修正を保存できませんでした。");
      setSelected(null);
      setModel(null);
      setData(null);
      setAttempt((current) => current + 1);
      setFeedback({ error: false, text: "修正を保存しました。売上と客数に反映されます。" });
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "修正を保存できませんでした。" });
    } finally {
      setSending(false);
      onSavingChange(false);
    }
  }

  async function submitRequest(event: FormEvent) {
    event.preventDefault();
    if (selected?.mode !== "request" || !reason.trim() || sending) return;
    setSending(true);
    setFeedback(null);
    try {
      const result = await send({ saleId: selected.id, reason });
      if (result.requested !== true) throw new Error("依頼を送信できませんでした。");
      setData((current) => current && { ...current, requested: [...current.requested, selected.id] });
      setSelected(null);
      setReason("");
      setFeedback({ error: false, text: "修正依頼を送りました。" });
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "依頼を送信できませんでした。" });
    } finally {
      setSending(false);
    }
  }

  const stores = new Map<string, { label: string; amount: number; customerCount: number }>();
  let amount = 0;
  let customers = 0;
  for (const receipt of data?.receipts ?? []) {
    const store = stores.get(receipt.store.id) ?? { label: receipt.store.label, amount: 0, customerCount: 0 };
    store.amount += receipt.amount;
    store.customerCount += receipt.customerCount;
    stores.set(receipt.store.id, store);
    amount += receipt.amount;
    customers += receipt.customerCount;
  }

  return (
    <section className="space-y-4" aria-labelledby="register-sales-title">
      <h2 id="register-sales-title" className="text-xl font-semibold">{formatJstDateLabel(day)}の担当分売上</h2>
      {loadError ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">{loadError}</p>
          <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => {
            setLoadError("");
            setAttempt((current) => current + 1);
          }}>再読み込み</button>
        </div>
      ) : !data ? <p role="status" className="text-sm text-muted-foreground">売上を読み込み中…</p> : (
        <>
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-4">
            <div><dt className="text-sm">売上合計</dt><dd className="text-xl font-semibold">{formatSalesYen(amount)}</dd></div>
            <div><dt className="text-sm">客数</dt><dd className="text-xl font-semibold">{customers}人</dd></div>
          </dl>
          {stores.size > 0 && <ul className="space-y-1 text-sm">
            {[...stores].map(([id, store]) => <li key={id}>{store.label}　{formatSalesYen(store.amount)}・{store.customerCount}人</li>)}
          </ul>}
          {data.receipts.length === 0 ? <p className="text-sm text-muted-foreground">登録された会計はありません。</p> : (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">担当した会計</h3>
              <ul className="space-y-2">
                {data.receipts.map((receipt) => <li key={receipt.id} className="rounded-lg border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <p>{receipt.timeKnown === false ? "時刻不明" : formatJstTime(new Date(receipt.time))}　{receipt.store.label}</p>
                      <p className="text-muted-foreground">{formatSalesYen(receipt.amount)}・{receipt.customerCount}人・{receipt.payment}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {data.corrected.includes(receipt.id) && <span className="text-muted-foreground">修正済み</span>}
                      {data.canEdit && <button type="button" className="min-h-10 rounded-lg border px-3"
                        disabled={sending} aria-expanded={selected?.id === receipt.id && selected.mode === "edit"}
                        onClick={() => void select(receipt.id, "edit")}>修正する</button>}
                      {data.requested.includes(receipt.id) ? <span className="text-muted-foreground">依頼済み</span> : (
                        <button type="button" className="min-h-10 rounded-lg border px-3"
                          disabled={sending} aria-expanded={selected?.id === receipt.id && selected.mode === "request"}
                          onClick={() => void select(receipt.id, "request")}>修正を依頼</button>
                      )}
                    </div>
                  </div>
                  {selected?.id === receipt.id && selected.mode === "edit" && (model
                    ? <EmployeeSaleEditForm model={model} saving={sending} onSave={saveEdit} />
                    : <p role="status" className="mt-2 text-sm">会計を読み込み中…</p>)}
                  {selected?.id === receipt.id && selected.mode === "request" && <form onSubmit={submitRequest} className="mt-3 space-y-2">
                    <label className="block text-sm">依頼内容
                      <textarea className="mt-1 block w-full rounded-lg border bg-background p-2" rows={2}
                        required maxLength={500} value={reason} disabled={sending} onChange={(event) => setReason(event.target.value)} />
                    </label>
                    <button type="submit" disabled={sending || !reason.trim()} className="min-h-10 rounded-lg bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50">
                      {sending ? "送信中…" : "修正依頼を送る"}
                    </button>
                  </form>}
                </li>)}
              </ul>
            </div>
          )}
        </>
      )}
      {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-destructive" : "text-sm"}>{feedback.text}</p>}
    </section>
  );
}
