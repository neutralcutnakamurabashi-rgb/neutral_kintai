import { formatJstDateKey, parseWorkDate } from "@/lib/time/dates";

export type ParsedSalesRow = {
  workDateKey: string;
  amount: number;
  customerCount: number;
};

const SKIP_LABEL = /合計|勤務日数|平均|日付/;

export function parseSheetNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value);
  }

  const text = String(value).replace(/[¥,\s]/g, "");
  if (!text || text === "—" || text === "-") return null;

  const num = Number(text);
  return Number.isFinite(num) ? Math.round(num) : null;
}

export function parseJapaneseWorkDateInPeriod(
  label: unknown,
  periodStart: Date,
  periodEnd: Date,
): string | null {
  if (label == null) return null;
  const text = String(label).trim();
  if (!text || SKIP_LABEL.test(text)) return null;

  const match = text.match(/(\d{1,2})月(\d{1,2})日/);
  if (!match) return null;

  const month = Number(match[1]);
  const day = Number(match[2]);
  const startKey = formatJstDateKey(periodStart);
  const startYear = Number(startKey.split("-")[0]);

  for (const year of [startYear, startYear + 1]) {
    const workDateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const workDate = parseWorkDate(workDateKey);
    if (workDate >= periodStart && workDate <= periodEnd) {
      return workDateKey;
    }
  }

  return null;
}

export function parseSalesSheetRows(
  rows: unknown[][],
  periodStart: Date,
  periodEnd: Date,
): ParsedSalesRow[] {
  const parsed: ParsedSalesRow[] = [];

  for (const row of rows) {
    const workDateKey = parseJapaneseWorkDateInPeriod(row[0], periodStart, periodEnd);
    if (!workDateKey) continue;

    const amount = parseSheetNumber(row[1]);
    const customerCount = parseSheetNumber(row[2]);
    if (amount == null || customerCount == null) continue;

    parsed.push({ workDateKey, amount, customerCount });
  }

  return parsed;
}
