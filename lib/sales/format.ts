export function formatSalesYen(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `¥${amount.toLocaleString("ja-JP")}`;
}
