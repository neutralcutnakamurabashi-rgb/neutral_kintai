import { parseJapaneseWorkDateInPeriod } from "@/lib/sales/parse-rows";
import { parseWorkDate } from "@/lib/time/dates";

const JST_TIMEZONE = "Asia/Tokyo";

const DATA_START_ROW = 4;
const DATA_END_ROW = 50;

/** 個人売上シート B列の日付表記（例: 6月29日月） */
export function formatSalesSheetDateLabel(dateKey: string): string {
  const date = parseWorkDate(dateKey);
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: JST_TIMEZONE,
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).formatToParts(date);

  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const weekday =
    parts.find((part) => part.type === "weekday")?.value?.replace("曜", "") ?? "";

  return `${month}月${day}日${weekday}`;
}

export function findSalesSheetRowNumber(
  dateCells: unknown[][],
  workDateKey: string,
  periodStart: Date,
  periodEnd: Date,
): number | null {
  const label = formatSalesSheetDateLabel(workDateKey);
  const [, month, day] = workDateKey.split("-").map(Number);

  for (let index = 0; index < dateCells.length; index += 1) {
    const cell = dateCells[index]?.[0];
    if (cell == null) continue;
    const text = String(cell).trim();
    if (!text) continue;

    const parsed = parseJapaneseWorkDateInPeriod(text, periodStart, periodEnd);
    if (parsed === workDateKey) {
      return DATA_START_ROW + index;
    }

    if (text === label || text.includes(`${month}月${day}日`)) {
      return DATA_START_ROW + index;
    }
  }

  return null;
}

export const SALES_SHEET_DATA_RANGE_SUFFIX = `B${DATA_START_ROW}:D${DATA_END_ROW}`;

export const SALES_SHEET_MANUAL_ENTRY_NOTE =
  "個人売上シートへの反映に失敗しました。該当日をスプレッドシートに手入力してください。";

export const SALES_SHEET_NOT_CONFIGURED_NOTE =
  "売上シートが未設定です。該当日をスプレッドシートに手入力してください。";

export { DATA_START_ROW };
