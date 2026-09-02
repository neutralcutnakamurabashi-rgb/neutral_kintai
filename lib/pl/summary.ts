import type { StorePlSummary } from "@/lib/admin/types";

export type PlStoreTotal = {
  storeName: string;
  regularHours: number;
  overtimeHours: number;
  workHours: number;
  moveHours: number;
  laborCostYen: number;
};

export function roundPlHours(hours: number): number {
  return Math.floor(hours * 2) / 2;
}

/** 時間内 = 総労働時間 − 時間外（丸め後の合計同士を引いて一致させる） */
export function regularPlHours(
  workHours: number,
  overtimeHours: number,
): number {
  return roundPlHours(Math.max(0, workHours - overtimeHours));
}

export function sumPlRows(
  rows: StorePlSummary[],
): Omit<PlStoreTotal, "storeName"> {
  const workHours = roundPlHours(
    rows.reduce((sum, row) => sum + row.workHours, 0),
  );
  const overtimeHours = roundPlHours(
    rows.reduce((sum, row) => sum + row.overtimeHours, 0),
  );
  const moveHours = roundPlHours(
    rows.reduce((sum, row) => sum + row.moveHours, 0),
  );
  const laborCostYen = rows.reduce(
    (sum, row) => sum + (row.laborCostYen ?? 0),
    0,
  );
  return {
    regularHours: regularPlHours(workHours, overtimeHours),
    overtimeHours,
    workHours,
    moveHours,
    laborCostYen,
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
