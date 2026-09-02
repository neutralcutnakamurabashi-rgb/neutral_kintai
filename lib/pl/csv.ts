import type { StorePlSummary } from "@/lib/admin/types";
import { buildPlStoreTotals, regularPlHours } from "@/lib/pl/summary";

export function plSummariesToCsv(rows: StorePlSummary[]): string {
  const header = [
    "従業員",
    "店舗",
    "時間内(h)",
    "時間外(h)",
    "総労働時間(h)",
    "移動時間(h)",
    "人件費(円)",
  ];
  const lines = rows.map((row) => [
    row.employeeName,
    row.storeName,
    String(regularPlHours(row.workHours, row.overtimeHours)),
    String(row.overtimeHours),
    String(row.workHours),
    String(row.moveHours),
    row.laborCostYen == null ? "" : String(row.laborCostYen),
  ]);

  const storeNames = [...new Set(rows.map((row) => row.storeName))].sort();
  const storeTotals = buildPlStoreTotals(storeNames, rows);
  const totalLines = storeTotals.map((item) => [
    "【店舗合計】",
    item.storeName,
    String(item.regularHours),
    String(item.overtimeHours),
    String(item.workHours),
    String(item.moveHours),
    String(item.laborCostYen),
  ]);

  return [
    header,
    ...lines,
    ...(totalLines.length > 0 ? [[] as string[], ...totalLines] : []),
  ]
    .map((cols) =>
      cols.length === 0
        ? ""
        : cols.map((col) => `"${col.replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");
}
