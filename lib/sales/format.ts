import type { AdminDailySalesRow } from "@/lib/admin/types";

export function formatSalesYen(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `¥${amount.toLocaleString("ja-JP")}`;
}

export const salesSourceLabel: Record<AdminDailySalesRow["source"], string> = {
  sheet: "シート同期",
  kiosk: "キオスク",
  admin: "管理画面",
  register: "レジ",
  register_and_manual: "レジ・桜台手入力",
};
