import { formatJstDateKey } from "@/lib/time/dates";

export const sakuradaiRegisterStore = "sakuradai";
const productionCutoverDate = "2026-12-08";
const productionSakuradaiCutoverDate = "2026-12-11";

export function isSalesDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00+09:00");
  return Number.isFinite(date.getTime()) && formatJstDateKey(date) === value;
}

export function registerSalesCutover() {
  const value = process.env.REGISTER_SALES_CUTOVER_DATE
    ?? (process.env.VERCEL_ENV === "production" ? productionCutoverDate : "");
  return value && isSalesDate(value) ? value : null;
}

export function isSakuradaiStoreName(name?: string) {
  return name === "桜台店" || name === "桜台";
}

export function sakuradaiSalesCutover() {
  const value = process.env.REGISTER_SALES_SAKURADAI_CUTOVER_DATE
    ?? (process.env.VERCEL_ENV === "production" ? productionSakuradaiCutoverDate : "");
  return value && isSalesDate(value) ? value : null;
}

export function usesRegisterSales(day: string, store?: string) {
  const start = registerSalesCutover();
  if (store === sakuradaiRegisterStore) {
    const sakuradai = sakuradaiSalesCutover();
    if (!sakuradai || day < sakuradai) return false;
  }
  return start !== null && day >= start;
}
