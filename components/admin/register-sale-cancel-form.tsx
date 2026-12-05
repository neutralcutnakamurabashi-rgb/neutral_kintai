"use client";

import { useActionState, useState } from "react";

export function RegisterSaleCancelForm({ action, revision }: {
  action: (previous: string | null, data: FormData) => Promise<string | null>;
  revision: string;
}) {
  const [error, submit, pending] = useActionState(action, null);
  const [reason, setReason] = useState("");

  return (
    <form action={submit} className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <input name="revision" type="hidden" value={revision} />
      <p className="text-sm">取り消した会計は売上・客数の集計から外れ、取消履歴が残ります。</p>
      <p className="text-sm">決済サービスでの返金は別途行ってください。</p>
      <label className="grid gap-1 text-sm">取消理由
        <textarea name="reason" required maxLength={500} rows={2} value={reason} onChange={(event) => setReason(event.target.value)}
          className="min-h-10 rounded-md border border-input bg-background p-2 text-sm" />
      </label>
      <button type="submit" disabled={pending}
        className="min-h-10 rounded-md bg-destructive px-4 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "取消中…" : "この会計を取り消す"}
      </button>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
    </form>
  );
}
