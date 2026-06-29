import { formatJstDateKey } from "@/lib/time/dates";

/** 入社日から在籍期間ラベル（例: 2年0ヶ月） */
export function formatTenureLabel(hireDate: Date, today = new Date()): string {
  const hireKey = formatJstDateKey(hireDate);
  const todayKey = formatJstDateKey(today);

  const [hireYear, hireMonth, hireDay] = hireKey.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = todayKey.split("-").map(Number);

  let years = todayYear - hireYear;
  let months = todayMonth - hireMonth;

  if (todayDay < hireDay) {
    months -= 1;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years < 0) {
    return "—";
  }

  return `${years}年${months}ヶ月`;
}
