"use client";

import { useEffect, useState } from "react";

import { formatSalesYen } from "@/lib/sales/format";
import type { KioskRegisterReceipt } from "@/lib/sales/kiosk-register-sales";
import { formatJstDateLabel, formatJstTime } from "@/lib/time/dates";

const endpoint = "/api/kiosk/sales/register";
type SalesData = { receipts: KioskRegisterReceipt[]; requested: string[] };

export function KioskRegisterSales({ employeeId, pin, day }: {
  employeeId: string; pin: string; day: string;
}) {
  const [data, setData] = useState<SalesData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState("");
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

  async function submitRequest(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId || !reason.trim() || sending) return;
    setSending(true);
    setFeedback(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId, pin, day, saleId: selectedId, reason }),
      });
      const result = await response.json();
      if (!response.ok || result.requested !== true) {
        setFeedback({ error: true, text: result.error ?? "依頼を送信できませんでした。" });
        return;
      }
      setData((current) => current && { ...current, requested: [...current.requested, selectedId] });
      setSelectedId("");
      setReason("");
      setFeedback({ error: false, text: "修正依頼を送りました。" });
    } catch {
      setFeedback({ error: true, text: "依頼を送信できませんでした。もう一度お試しください。" });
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
                    {data.requested.includes(receipt.id) ? <span className="text-muted-foreground">依頼済み</span> : (
                      <button type="button" className="min-h-10 rounded-lg border px-3"
                        disabled={sending} aria-expanded={selectedId === receipt.id}
                        onClick={() => {
                          setSelectedId(selectedId === receipt.id ? "" : receipt.id);
                          setReason("");
                          setFeedback(null);
                        }}>修正を依頼</button>
                    )}
                  </div>
                  {selectedId === receipt.id && <form onSubmit={submitRequest} className="mt-3 space-y-2">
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
          {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-destructive" : "text-sm"}>{feedback.text}</p>}
        </>
      )}
    </section>
  );
}
