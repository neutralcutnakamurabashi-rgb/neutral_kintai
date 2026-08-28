export function formatYen(value: number): string {
  return `¥${value.toLocaleString("ja-JP")}`;
}

export function formatHours(value: number): string {
  return value.toFixed(2);
}
