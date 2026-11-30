import type { PayrollFindingKind } from "./contracts";

/** Structural payroll findings are not dismissible. The reviewer instead picks
 * one bounded correction, which is recorded and applied to the review. */
export type PayrollCorrectionCode =
  | "keep_recorded"
  | "exclude_day"
  | "mark_leave"
  | "use_recorded_timezone"
  | "use_profile_timezone";

export type PayrollCorrectionOption = {
  code: PayrollCorrectionCode;
  label: string;
  detail: string;
  effect: "keep" | "exclude";
};

const KEEP_RECORDED: PayrollCorrectionOption = {
  code: "keep_recorded",
  label: "Keep recorded time payable",
  detail: "Use the recorded session time for this review and clear the structural block.",
  effect: "keep",
};
const EXCLUDE_DAY: PayrollCorrectionOption = {
  code: "exclude_day",
  label: "Exclude this day from pay",
  detail: "Move the day's payable time to manual exclusions and clear the structural block.",
  effect: "exclude",
};
const MARK_LEAVE: PayrollCorrectionOption = {
  code: "mark_leave",
  label: "Mark as leave — no pay",
  detail: "Treat the day as leave; recorded time is not payable.",
  effect: "exclude",
};
const USE_RECORDED_TIMEZONE: PayrollCorrectionOption = {
  code: "use_recorded_timezone",
  label: "Use the recorded timezone",
  detail: "Keep the time as recorded and clear the timezone block.",
  effect: "keep",
};
const USE_PROFILE_TIMEZONE: PayrollCorrectionOption = {
  code: "use_profile_timezone",
  label: "Use the employee profile timezone",
  detail: "Keep the time payable using the profile timezone; the chosen correction is recorded.",
  effect: "keep",
};

const BY_KIND: Partial<Record<PayrollFindingKind, PayrollCorrectionOption[]>> = {
  no_schedule: [KEEP_RECORDED, EXCLUDE_DAY, MARK_LEAVE],
  no_session: [KEEP_RECORDED, EXCLUDE_DAY],
  source_conflict: [KEEP_RECORDED, EXCLUDE_DAY],
  timezone_changed: [USE_RECORDED_TIMEZONE, USE_PROFILE_TIMEZONE],
};

export function payrollCorrectionOptions(kind: PayrollFindingKind): PayrollCorrectionOption[] {
  return BY_KIND[kind] ?? [KEEP_RECORDED, EXCLUDE_DAY];
}

export function payrollCorrectionOption(kind: PayrollFindingKind, code: unknown): PayrollCorrectionOption | null {
  return payrollCorrectionOptions(kind).find((option) => option.code === code) ?? null;
}
