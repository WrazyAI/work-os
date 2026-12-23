import { payrollCorrectionOption, type PayrollCorrectionCode } from "@wrazy/work-os-shared/payroll/corrections";
import type { PayrollDayResult } from "@wrazy/work-os-shared/payroll/contracts";
import { addPayrollDays, currentPayrollWindowForDate, payrollStandardWindow, payrollWindowDayCount } from "@wrazy/work-os-shared/payroll/window";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";

export const employees = [
  ["Ada Okafor", "Release checks", "Checked the staging sequence and documented a rollback path.", "Confirm the release owner."],
  ["Luis Moreno", "Customer support", "Reviewed support requests and assigned the incoming queue.", "Follow up on outstanding tickets."],
  ["Mei Tanaka", "Design systems", "Reviewed contrast and updated the component library.", "Check keyboard navigation."],
  ["Ben Sato", "Platform reliability", "Reviewed delivery logs and verified the retry window.", "Watch the next scheduled run."],
  ["Hugo Berg", "Staging access", "Checked the staging roster and removed outdated instructions.", "Verify the revised checklist."],
  ["Chloe Marin", "Webhook retries", "Tested retry limits and recorded failure cases.", "Review the alert thresholds."],
  ["Farid Mensah", "Team onboarding", "Tested account setup and updated the welcome guide.", "Collect feedback from new starters."],
  ["Nora Ellis", "Reporting", "Reconciled weekly figures and published the changes.", "Review the next reporting window."],
] as const;

export type Status = "Needs review" | "Approved" | "Analyzing" | "Failed" | "Ready";
export type Audit = {
  id: string; name: string; personId: string; status: Status; from: string; through: string; payDate: string;
  revision: number; days: PayrollDayResult[]; work: typeof employees[number]; used: boolean;
};
export type Decisions = Record<string, "Approve" | "Reject" | PayrollCorrectionCode>;

export function periodText({ from, through }: Pick<Audit, "from" | "through">) {
  return from.slice(0, 7) === through.slice(0, 7)
    ? payrollFullDate(through).replace(/\d+,/, day => Number(from.slice(-2)) + "–" + day)
    : payrollFullDate(from) + " – " + payrollFullDate(through);
}

// Completed periods only. A running or failed first analysis has no visible hours.
export function ledgerSamples(today: string, rebuilding = false): Audit[] {
  const latest = currentPayrollWindowForDate(today).from;
  const previous = payrollStandardWindow(latest).from;
  const states: Status[] = [rebuilding ? "Analyzing" : "Needs review", "Approved", "Failed",
    "Ready", "Needs review", "Analyzing", "Approved", "Ready", "Approved", "Approved", "Needs review", "Approved"];
  return states.map((status, index) => {
    const work = employees[index % employees.length];
    const payDate = index < employees.length ? latest : previous;
    const { from, through } = payrollStandardWindow(payDate);
    const id = "a-" + (index + 1);
    const days: PayrollDayResult[] = [];
    if (status !== "Failed" && status !== "Analyzing") {
      for (let n = 0; n < payrollWindowDayCount(from, through); n++) {
        const date = addPayrollDays(from, n);
        if ([0, 6].includes(new Date(date).getUTCDay())) continue;
        const recorded = 355 + (index * 43 + n * 97) % 162;
        const inactivity = (n + index) % 4 === 0 ? 6 : 0;
        const outside = days.length === 1 ? 5 : 0;
        const recommended = recorded - 30 - inactivity - outside;
        days.push({
          id: id + date, date, week: n < 7 ? 1 : 2,
          scope: { organizationId: "preview", personId: work[0] }, partition: [],
          exactMs: { payable: recommended * 60000, break: 1800000, inactivity: inactivity * 60000,
            held: 0, manual: 0, outside: outside * 60000 },
          minutes: { recorded, eligibleTracked: recorded - outside, outside, break: 30, inactivity,
            held: 0, manualExcluded: 0, recommended, approved: status === "Approved" ? recommended : 0 },
          findings: [], blockers: [], sourceHash: "sample", decisionKeys: [],
        });
      }
    }
    return { id, work, name: work[0], personId: "sample-" + (index % employees.length + 1), from, through, payDate, days, status,
      revision: status === "Failed" || (status === "Analyzing" && index !== 0) ? 0 : index % 3 === 0 ? 2 : 1,
      used: status === "Approved" && index % 2 === 1 };
  });
}

export function findingsFor(row: Audit) {
  if (row.status !== "Needs review") return [];
  if (row.id === "a-5") {
    const day = row.days[2];
    return [{ date: day.date, title: "Missing schedule", time: "Full day", minutes: day.minutes.recommended,
      correction: true, reason: "No shift was found for this session. Choose how the recorded day should count." }];
  }
  return [
    { correction: false, date: row.days[0].date, title: "Unverified activity", time: "10:14–10:31", minutes: 17,
      reason: "Tracking continued without activity coverage. Check the session before excluding this interval." },
    { correction: false, date: row.days[3].date, title: "Break mismatch", time: "12:14–12:30", minutes: 16,
      reason: "The provider reported an earlier break start. The scheduled 12:30–13:00 break is already excluded." },
  ];
}

export function projectedDays(row: Audit, choices: Decisions) {
  const flags = findingsFor(row);
  return row.days.map(day => {
    const flag = flags.find(item => item.date === day.date);
    if (!flag) return day;
    const choice = choices[flag.date];
    const exclude = flag.correction ? payrollCorrectionOption("no_schedule", choice)?.effect === "exclude" : choice === "Reject";
    if (!exclude) return day;
    const recommended = day.minutes.recommended - flag.minutes;
    return { ...day, minutes: { ...day.minutes, recommended, manualExcluded: flag.minutes },
      exactMs: { ...day.exactMs, payable: recommended * 60000, manual: flag.minutes * 60000 } };
  });
}

export function total(days: PayrollDayResult[], field: keyof PayrollDayResult["minutes"]) {
  return days.reduce((sum, day) => sum + day.minutes[field], 0);
}

export function filterAudits(rows: Audit[], search: string, status: string, from: string, through: string) {
  return rows.filter(row => row.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (!status || status === row.status) && (!from || row.through >= from) && (!through || row.from <= through));
}
