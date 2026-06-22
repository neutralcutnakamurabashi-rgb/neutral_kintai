import type { StorePlSummary } from "@/lib/admin/types";

export function plSummariesToCsv(rows: StorePlSummary[]): string {
  const header = ["従業員", "店舗", "稼働時間(h)", "移動時間(h)", "合計(h)"];
  const lines = rows.map((row) => {
    const total = Math.round((row.workHours + row.moveHours) * 10) / 10;
    return [
      row.employeeName,
      row.storeName,
      String(row.workHours),
      String(row.moveHours),
      String(total),
    ];
  });

  return [header, ...lines]
    .map((cols) =>
      cols.map((col) => `"${col.replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");
}
