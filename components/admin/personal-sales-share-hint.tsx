"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

export function PersonalSalesShareHint({
  serviceAccountEmail,
}: {
  serviceAccountEmail: string | null;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!serviceAccountEmail) return;
    try {
      await navigator.clipboard.writeText(serviceAccountEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl bg-muted/30 p-4 ring-1 ring-foreground/10">
      <p className="text-sm font-medium">人が増えたときの個人売上シート</p>
      <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
        <li>その人の個人売上シートを開く。</li>
        <li>
          「共有」から下のメールアドレスを
          <span className="font-medium text-foreground"> 編集者 </span>
          として追加する。
        </li>
        <li>
          従業員管理で、そのシートの URL を「個人売上シート URL」に登録する。
        </li>
      </ol>
      {serviceAccountEmail && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md bg-background px-2 py-1 text-xs">
            {serviceAccountEmail}
          </code>
          <Button type="button" size="sm" variant="outline" onClick={handleCopy}>
            {copied ? "コピーしました" : "メールアドレスをコピー"}
          </Button>
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        編集者として共有しないと、キオスクで入れた売上がシートに書き戻されません。
      </p>
    </div>
  );
}
