import { currentPayrollWindowForDate, payrollStandardWindow } from "@wrazy/work-os-shared/payroll/window";

export function payPeriodPresets(today: string) {
  const current = currentPayrollWindowForDate(today);
  const last = payrollStandardWindow(current.from);
  return [{ label: "Last pay period", from: last.from, to: last.through }, { label: "Current period", from: current.from, to: current.through }];
}
