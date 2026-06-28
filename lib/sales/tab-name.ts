import { formatJstDateKey } from "@/lib/time/dates";

/** 締め期間開始日から個人売上シートのタブ名（例: R8.6月度）を生成 */
export function buildSalesSheetTabName(periodStartDate: Date): string {
  const [year, month] = formatJstDateKey(periodStartDate).split("-").map(Number);
  const reiwa = year - 2018;
  return `R${reiwa}.${month}月度`;
}
