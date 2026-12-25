import { useMemo, useRef, type KeyboardEvent } from "react";
import { ArrowRight } from "lucide-react";
import type { PayrollDayResult, PayrollReview, PayrollTotals } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { addPayrollDays, payrollWindowDayCount } from "@wrazy/work-os-shared/payroll/window";
import { formatMinutes } from "../data";
import { periodText } from "./parts";
import { Button } from "../../ui/Button";

/** Where recorded time went. `fill` names the ink shared by the bars and the
 * table, so a colour is never the only thing that says what a minute is. */
const SPLIT: { key: keyof PayrollTotals; label: string; fill: string }[] = [
  { key: "recommended", label: "Payable", fill: "payable" },
  { key: "held", label: "Held for review", fill: "held" },
  { key: "break", label: "Unpaid break", fill: "break" },
  { key: "inactivity", label: "Inactivity", fill: "inactivity" },
  { key: "outside", label: "Outside schedule", fill: "outside" },
  { key: "manualExcluded", label: "Manual exclusions", fill: "manual" },
];

export type ReportDay = { date: string; day: PayrollDayResult | null };

/** Every date in the window in order, so a weekend or a day without a record is
 * a visible gap instead of two neighbours that were never next to each other. */
export function reportDays(period: { from: string; through: string }, days: PayrollDayResult[]): ReportDay[] {
  const records = new Map(days.map((day) => [day.date, day]));
  const length = payrollWindowDayCount(period.from, period.through);
  const dates = length > 0 && length <= 62 ? Array.from({ length }, (_, index) => addPayrollDays(period.from, index)) : [];
  for (const date of records.keys()) if (!dates.includes(date)) dates.push(date);
  return dates.sort().map((date) => ({ date, day: records.get(date) ?? null }));
}

/** The first day with time on it, so the chart never opens on an empty one. */
export function firstWorkedDay(days: ReportDay[]) {
  return (days.find(({ day }) => day && day.minutes.recorded > 0) ?? days.find(({ day }) => day) ?? days[0])?.date ?? null;
}

const weekday = (date: string, style: "short" | "long") =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });

export function describeDay({ date, day }: ReportDay) {
  if (!day) return `${payrollFullDate(date)}: no daily record.`;
  const rest = SPLIT.slice(1).filter(({ key }) => day.minutes[key] > 0).map(({ key, label }) => `${label} ${formatMinutes(day.minutes[key])}`);
  return `${payrollFullDate(date)}: ${formatMinutes(day.minutes.recommended)} payable of ${formatMinutes(day.minutes.recorded)} recorded.${rest.length ? ` ${rest.join(", ")}.` : ""}`;
}

const recorded = (day: PayrollDayResult) => Math.max(day.minutes.recorded, SPLIT.reduce((sum, { key }) => sum + day.minutes[key], 0));

export function PayrollDayChart({ days, selected, onSelect }: { days: ReportDay[]; selected: string | null; onSelect: (date: string) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const peak = useMemo(() => {
    const longest = Math.max(0, ...days.map(({ day }) => day ? recorded(day) : 0));
    return Math.max(60, Math.ceil(longest / 60) * 60);
  }, [days]);
  const index = Math.max(0, days.findIndex(({ date }) => date === selected));
  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: days.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = Math.min(days.length - 1, Math.max(0, next));
    onSelect(days[target]!.date);
    group.current?.querySelectorAll<HTMLButtonElement>("button")[target]?.focus();
  };
  return <div className="pr-chart" data-long={days.length > 16 || undefined}>
    <div className="pr-chart-scale" aria-hidden="true"><span>{formatMinutes(peak)}</span><span>{formatMinutes(peak / 2)}</span><span>0</span></div>
    <div className="pr-bars" ref={group} role="group" onKeyDown={onKeyDown}
      aria-label={`Daily hours for ${payrollFullDate(days[0]!.date)} to ${payrollFullDate(days.at(-1)!.date)}. Use the arrow keys to move between days.`}>
      {days.map((entry, position) => {
        const { date, day } = entry;
        const total = day ? recorded(day) : 0;
        return <button type="button" key={date} aria-pressed={position === index} aria-label={describeDay(entry)}
          tabIndex={position === index ? 0 : -1} data-missing={!day || undefined}
          data-weekend={["Sat", "Sun"].includes(weekday(date, "short")) || undefined} onClick={() => onSelect(date)}>
          <span className="pr-bar" aria-hidden="true">
            {total ? <span style={{ height: `${(total / peak) * 100}%` }}>
              {SPLIT.filter(({ key }) => day!.minutes[key] > 0).map(({ key, fill }) =>
                <i key={key} data-fill={fill} style={{ flexGrow: day!.minutes[key] }} />)}
            </span> : null}
          </span>
          <b aria-hidden="true">{Number(date.slice(-2))}</b>
          <small aria-hidden="true">{weekday(date, "short").slice(0, 2)}<span>{weekday(date, "short").slice(2)}</span></small>
        </button>;
      })}
    </div>
  </div>;
}

/** The selected day beside the whole period, from the saved totals. The two
 * columns are never added together here: the period column is the audit's own. */
export function PayrollHours({ record, days, selected, onSelect, onOpenDay }: {
  record: PayrollReview; days: ReportDay[]; selected: string | null; onSelect: (date: string) => void; onOpenDay: () => void;
}) {
  const entry = days.find(({ date }) => date === selected) ?? days[0]!;
  const minutes = entry.day?.minutes;
  const rows = SPLIT.filter(({ key }) => key === "recommended" || record.totals[key] > 0 || (minutes?.[key] ?? 0) > 0);
  return <>
    <h4 className="pr-chart-title">Daily hours</h4>
    <PayrollDayChart days={days} selected={entry.date} onSelect={onSelect} />
    <div className="pr-readout">
      <span>{weekday(entry.date, "long")}, {payrollFullDate(entry.date)}</span>
      <b>{minutes ? `${formatMinutes(minutes.recommended)} payable` : "No daily record"}</b>
    </div>
    <div className="pr-split">
      <table>
        <caption className="sr-only">Selected day compared with the whole period</caption>
        <thead><tr><th scope="col">Time</th><th scope="col">This day</th><th scope="col">Whole period</th></tr></thead>
        <tbody>
          <tr><th scope="row">Recorded</th><td>{minutes ? formatMinutes(minutes.recorded) : "—"}</td><td>{formatMinutes(record.totals.recorded)}</td></tr>
          {rows.map(({ key, label, fill }) => <tr key={key}>
            <th scope="row"><i data-fill={fill} aria-hidden="true" />{label}</th>
            <td>{minutes ? formatMinutes(minutes[key]) : "—"}</td><td>{formatMinutes(record.totals[key])}</td>
          </tr>)}
        </tbody>
      </table>
      {entry.day ? <Button kind="quiet" trailingIcon={ArrowRight} onClick={onOpenDay}>Open this day</Button> : null}
    </div>
    <p className="pr-note">{periodText(record.period.from, record.period.through)}. Days follow {record.period.timezone.replaceAll("_", " ")} time.</p>
  </>;
}
