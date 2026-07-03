import type { StorePlSummary } from "@/lib/admin/types";

export type PlStoreTotal = {
  storeName: string;
  workHours: number;
  overtimeHours: number;
  moveHours: number;
  totalHours: number;
};

export function roundPlHours(hours: number): number {
  return Math.floor(hours * 2) / 2;
}

export function sumPlRows(rows: StorePlSummary[]): Omit<PlStoreTotal, "storeName"> {
  const workHours = roundPlHours(rows.reduce((sum, row) => sum + row.workHours, 0));
  const overtimeHours = roundPlHours(
    rows.reduce((sum, row) => sum + row.overtimeHours, 0),
  );
  const moveHours = roundPlHours(rows.reduce((sum, row) => sum + row.moveHours, 0));
  return {
    workHours,
    overtimeHours,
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
