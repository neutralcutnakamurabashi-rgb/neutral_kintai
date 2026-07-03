import type { StorePlSummary } from "@/lib/admin/types";
import { buildPlStoreTotals, roundPlHours } from "@/lib/pl/summary";

export function plSummariesToCsv(rows: StorePlSummary[]): string {
  const header = [
    "従業員",
    "店舗",
    "稼働時間(h)",
    "残業時間(h)",
    "移動時間(h)",
    "合計(h)",
  ];
  const lines = rows.map((row) => {
    const total = roundPlHours(row.workHours + row.moveHours);
    return [
      row.employeeName,
      row.storeName,
      String(row.workHours),
      String(row.overtimeHours),
      String(row.moveHours),
      String(total),
    ];
  });

  const storeNames = [...new Set(rows.map((row) => row.storeName))].sort();
  const storeTotals = buildPlStoreTotals(storeNames, rows);
  const totalLines = storeTotals.map((item) => [
    "【店舗合計】",
    item.storeName,
    String(item.workHours),
    String(item.overtimeHours),
    String(item.moveHours),
    String(item.totalHours),
  ]);

  return [header, ...lines, ...(totalLines.length > 0 ? [[] as string[], ...totalLines] : [])]
    .map((cols) =>
      cols.length === 0
        ? ""
        : cols.map((col) => `"${col.replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");
}
