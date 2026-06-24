import type { StorePlSummary } from "@/lib/admin/types";

export type PlStoreTotal = {
  storeName: string;
  workHours: number;
  moveHours: number;
  totalHours: number;
};

export function roundPlHours(hours: number): number {
  return Math.round(hours * 10) / 10;
}

export function sumPlRows(rows: StorePlSummary[]): Omit<PlStoreTotal, "storeName"> {
  const workHours = roundPlHours(rows.reduce((sum, row) => sum + row.workHours, 0));
  const moveHours = roundPlHours(rows.reduce((sum, row) => sum + row.moveHours, 0));
  return {
    workHours,
    moveHours,
    totalHours: roundPlHours(workHours + moveHours),
  };
}

export function buildPlStoreTotals(
  storeNames: string[],
  rows: StorePlSummary[],
): PlStoreTotal[] {
  return storeNames.map((storeName) => ({
    storeName,
    ...sumPlRows(rows.filter((row) => row.storeName === storeName)),
  }));
}
