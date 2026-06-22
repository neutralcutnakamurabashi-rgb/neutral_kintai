export type AttendanceStatus =
  | "working"
  | "on_break"
  | "moving"
  | "off"
  | "paid_leave";

export function statusLabel(status: AttendanceStatus): string {
  const map: Record<AttendanceStatus, string> = {
    working: "勤務中",
    on_break: "休憩中",
    moving: "移動中",
    off: "退勤済",
    paid_leave: "有給",
  };
  return map[status];
}

export function statusVariant(
  status: AttendanceStatus,
): "default" | "secondary" | "warning" | "success" | "outline" {
  const map: Record<
    AttendanceStatus,
    "default" | "secondary" | "warning" | "success" | "outline"
  > = {
    working: "success",
    on_break: "warning",
    moving: "default",
    off: "outline",
    paid_leave: "secondary",
  };
  return map[status];
}
