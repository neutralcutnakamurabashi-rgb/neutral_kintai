"use client";

import { Button } from "@/components/ui/button";
import { plSummariesToCsv } from "@/lib/pl/csv";
import type { StorePlSummary } from "@/lib/admin/types";

export function PlExportButton({
  rows,
  periodLabel,
  disabled,
}: {
  rows: StorePlSummary[];
  periodLabel: string;
  disabled?: boolean;
}) {
  function handleExport() {
    if (rows.length === 0) return;

    const csv = `\uFEFF${plSummariesToCsv(rows)}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pl-${periodLabel.replace(/\s/g, "")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={disabled || rows.length === 0}
      onClick={handleExport}
    >
      CSVエクスポート
    </Button>
  );
}
