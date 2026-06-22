import type {
  CorrectionField as PrismaCorrectionField,
  CorrectionReason as PrismaCorrectionReason,
} from "@prisma/client";

import type { CorrectionField, CorrectionReasonId } from "@/lib/corrections";

const fieldToPrisma: Record<CorrectionField, PrismaCorrectionField> = {
  clock_in: "CLOCK_IN",
  clock_out: "CLOCK_OUT",
  break: "BREAK",
};

const fieldFromPrisma: Record<PrismaCorrectionField, CorrectionField> = {
  CLOCK_IN: "clock_in",
  CLOCK_OUT: "clock_out",
  BREAK: "break",
};

const reasonToPrisma: Record<CorrectionReasonId, PrismaCorrectionReason> = {
  forgot: "FORGOT",
  mistake: "MISTAKE",
  no_break: "NO_BREAK",
  mismatch: "MISMATCH",
};

const reasonFromPrisma: Record<PrismaCorrectionReason, CorrectionReasonId> = {
  FORGOT: "forgot",
  MISTAKE: "mistake",
  NO_BREAK: "no_break",
  MISMATCH: "mismatch",
};

export function toPrismaCorrectionField(
  field: CorrectionField,
): PrismaCorrectionField {
  return fieldToPrisma[field];
}

export function fromPrismaCorrectionField(
  field: PrismaCorrectionField,
): CorrectionField {
  return fieldFromPrisma[field];
}

export function toPrismaCorrectionReason(
  reason: CorrectionReasonId,
): PrismaCorrectionReason {
  return reasonToPrisma[reason];
}

export function fromPrismaCorrectionReason(
  reason: PrismaCorrectionReason,
): CorrectionReasonId {
  return reasonFromPrisma[reason];
}

export function correctionFieldLabel(field: CorrectionField): string {
  switch (field) {
    case "clock_in":
      return "出社時刻";
    case "clock_out":
      return "退社時刻";
    case "break":
      return "休憩時間";
  }
}

export function correctionReasonLabel(reason: CorrectionReasonId): string {
  switch (reason) {
    case "forgot":
      return "打刻忘れ";
    case "mistake":
      return "打刻間違え";
    case "no_break":
      return "休憩が取れなかった";
    case "mismatch":
      return "記録と実態が違った";
  }
}
