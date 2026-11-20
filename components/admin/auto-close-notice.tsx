import Link from "next/link";

import type { AutoCloseNotice as AutoCloseNoticeData } from "@/lib/monthly/auto-close";
import { Button } from "@/components/ui/button";

const TONE_CLASS = {
  warning: {
    box: "rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3",
    title: "text-sm font-medium text-amber-900 dark:text-amber-200",
  },
  success: {
    box: "rounded-xl border border-emerald-600/30 bg-emerald-600/5 px-4 py-3",
    title: "text-sm font-medium text-emerald-900 dark:text-emerald-200",
  },
  destructive: {
    box: "rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3",
    title: "text-sm font-medium text-destructive",
  },
} as const;

export function AutoCloseNotice({
  notice,
}: {
  notice: AutoCloseNoticeData | null;
}) {
  if (!notice) return null;

  const tone = TONE_CLASS[notice.tone];

  return (
    <div className={tone.box}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={tone.title}>{notice.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{notice.body}</p>
        </div>
        {notice.href && (
          <Link href={notice.href}>
            <Button size="sm" variant="outline">
              {notice.actionLabel ?? "開く"}
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}
