export function parseMoveToStoreId(deviceLabel: string | null): string | null {
  if (!deviceLabel) return null;
  const match = deviceLabel.match(/\|to:([^|]+)$/);
  return match?.[1] ?? null;
}
