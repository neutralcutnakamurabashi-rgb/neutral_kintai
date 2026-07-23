import type { ClosingPeriod } from "@/lib/admin/context";
import { eachDateKeyInPeriod } from "@/lib/admin/context";
import {
  minutesToDecimalHours,
  minutesToHourDisplay,
} from "@/lib/time/compute-session";
import { formatJstDateLabel, formatJstTime } from "@/lib/time/dates";
import { buildEffectiveWorkSession } from "@/lib/time/sync-session";
import type { GasSheetRow } from "@/lib/sheets/types";

export async function buildEmployeeGasRows(
  employeeId: string,
  period: ClosingPeriod,
): Promise<GasSheetRow[]> {
  const rows: GasSheetRow[] = [];

  for (const dateKey of eachDateKeyInPeriod(
    period.startDate,
    period.endDate,
  )) {
    const computed = await buildEffectiveWorkSession(employeeId, dateKey);
    if (!computed?.startedAt || !computed.endedAt) continue;
    if (computed.totalWorkMinutes == null) continue;

    const regularMinutes = computed.regularMinutes ?? 0;
    const overtimeMinutes = computed.overtimeMinutes ?? 0;

    rows.push({
      dateLabel: formatJstDateLabel(dateKey),
      clockIn: formatJstTime(computed.startedAt),
      breakTime: minutesToHourDisplay(computed.breakMinutesForDisplay),
      clockOut: formatJstTime(computed.endedAt),
      workHours: minutesToHourDisplay(computed.totalWorkMinutes),
      regularHours: minutesToHourDisplay(regularMinutes),
      overtimeHours:
        overtimeMinutes > 0 ? minutesToHourDisplay(overtimeMinutes) : "",
      actualDecimal: minutesToDecimalHours(computed.totalWorkMinutes),
      regularDecimal: minutesToDecimalHours(regularMinutes),
      overtimeDecimal:
        overtimeMinutes > 0 ? minutesToDecimalHours(overtimeMinutes) : 0,
    });
  }

  return rows;
}
