import Link from "next/link";

import type { UnclosedSessionRow } from "@/lib/admin/types";
import { Button } from "@/components/ui/button";

export function UnclosedSessionsAlert({
  sessions,
  title = "退勤未入力の勤務日があります",
}: {
  sessions: UnclosedSessionRow[];
  title?: string;
}) {
  if (sessions.length === 0) return null;

  const preview = sessions.slice(0, 5);
  const remaining = sessions.length - preview.length;

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-amber-950 dark:text-amber-200">
            {title}（{sessions.length}件）
          </p>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {preview.map((session) => (
              <li key={`${session.employeeId}-${session.workDateKey}`}>
                {session.workDateLabel} — {session.employeeName}（出社{" "}
                {session.clockIn} / {session.storeName}）
              </li>
            ))}
            {remaining > 0 && <li>ほか {remaining} 件</li>}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            月次の勤務一覧から「退社を入力」で修正できます。
          </p>
        </div>
        <Link href="/admin/monthly">
          <Button size="sm" variant="outline">
            月次勤怠を開く
          </Button>
        </Link>
      </div>
    </div>
  );
}
