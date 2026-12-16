import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatWorkOsDate } from "./dateFormat";
import { insightRangeSummary, onTimeRate } from "./insights";
import type { InsightDay, InsightsData } from "./types";

const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
const tasks = (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`;

export function comparablePeriod(data: InsightsData) {
  const before = data.comparison;
  const length = data.range === "day" ? 1 : data.range === "7d" ? 7 : 30;
  return before?.range === data.range && before.days.length === length && data.days.length === length
    ? before : null;
}

export function OutcomeReview({ data, onReference }: {
  data: InsightsData;
  onReference: (ref: InsightDay["references"][number]) => void;
}) {
  const { days, totals } = data;
  const [selected, select] = useState<string | null>(null);
  const day = days.find(item => item.date === selected) ?? days.at(-1);
  if (!day) return null;
  const index = days.indexOf(day);
  const previous = comparablePeriod(data);
  const change = previous ? totals.tasksCompleted - previous.totals.tasksCompleted : 0;
  const { closingCarryOver, closingOverdue, blockers, commitmentRate } = insightRangeSummary(data);
  const timing = onTimeRate(days);
  const peak = Math.max(1, ...days.map(item => item.tasksCompleted));
  const single = days.length === 1;
  const refs = day.references ?? [];

  return <section className="outcome-review" aria-label="Completed work">
    <div className="outcome-story">
      <h2><strong>{totals.tasksCompleted}</strong> {totals.tasksCompleted === 1 ? "task" : "tasks"} completed</h2>
      {previous && <p className="outcome-change">
        {change === 0 ? "Same as" : `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than`} {single ? "the day before" : `the previous ${days.length} days`} ({previous.totals.tasksCompleted})
      </p>}
      {!single && <div className="outcome-bars" role="group" aria-label="Tasks completed by day. Use arrow keys to explore." data-long={days.length > 7}>
        {days.map((item, i) => {
          const count = item.tasksCompleted;
          const label = days.length > 7 ? (i % 5 === 0 ? Number(item.date.slice(-2)) : "") : weekday.format(new Date(item.date));
          return <button type="button" key={item.date} tabIndex={i === index ? 0 : -1}
            aria-pressed={i === index} aria-label={`${formatWorkOsDate(item.date)}: ${tasks(count)} completed`}
            onClick={() => select(item.date)}
            onKeyDown={event => {
              let next: number;
              switch (event.key) {
                case "ArrowLeft": next = i - 1; break;
                case "ArrowRight": next = i + 1; break;
                case "Home": next = 0; break;
                case "End": next = days.length - 1; break;
                default: return;
              }
              event.preventDefault();
              if (!days[next]) return;
              select(days[next].date);
              event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
            }}>
            <span className="outcome-track">
              <span className="outcome-bar" style={{ height: `${count / peak * 100}%`, animationDelay: `${i * (days.length > 7 ? 3 : 16)}ms` }}>
                <b>{count}</b>
              </span>
            </span>
            <span>{label}</span>
          </button>;
        })}
      </div>}
      <div className="outcome-day">
        <div aria-live="polite" aria-atomic="true">
          <strong>{formatWorkOsDate(day.date)}</strong>
          <span>{day.tasksCompleted} completed · {day.planned ? `${day.plannedCompleted} of ${day.planned} planned` : "No plan"} · {day.updates} {day.updates === 1 ? "update" : "updates"}</span>
        </div>
        {!single && <div className="outcome-step">
          <button type="button" aria-label="Previous day" disabled={!index} onClick={() => select(days[index - 1].date)}><ChevronLeft size={17}/></button>
          <button type="button" aria-label="Next day" disabled={index === days.length - 1} onClick={() => select(days[index + 1].date)}><ChevronRight size={17}/></button>
        </div>}
      </div>
      {day.goal?.text && <p className="outcome-goal">Focus: {day.goal.text}</p>}
      {refs.length > 0 && <details className="outcome-links">
        <summary>View {refs.length} linked {refs.length === 1 ? "record" : "records"}</summary>
        <div>{refs.map(ref => {
          const key = `${ref.type}:${ref.id}`;
          if (ref.type === "check_in" || ref.type === "evidence") {
            return <div key={key} className="outcome-note"><span>{ref.type === "check_in" ? "Update" : "Evidence"}</span>{ref.label}</div>;
          }
          return <button type="button" key={key} onClick={() => onReference(ref)}>
            <span>{ref.type === "task" ? "Task" : "Plan"}</span>{ref.label}<ChevronRight size={15}/>
          </button>;
        })}</div>
      </details>}
    </div>
    <aside className="outcome-margin" aria-label="Plan and deadlines">
      <div className="outcome-plan">
        {commitmentRate !== null && <div className="outcome-ring">
          <svg aria-hidden="true" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="45"/>
            <circle cx="50" cy="50" r="45" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - commitmentRate}/>
          </svg>
          <strong>{commitmentRate}%</strong>
        </div>}
        <div><h3>Plan progress</h3><p>{totals.planned ? `${totals.plannedCompleted} of ${totals.planned} planned tasks finished` : "No planned tasks"}</p></div>
      </div>
      <div>
        <h3>On time</h3>
        <p>{timing.total ? <><strong>{timing.onTime} of {timing.total}</strong> completed {timing.total === 1 ? "task" : "tasks"} with due dates</> : "No due dates on completed tasks"}</p>
      </div>
      <div>
        <h3>At the end of the period</h3>
        <p><strong>{closingOverdue} overdue</strong> · {closingCarryOver} carried over</p>
        {blockers > 0 && <p>{blockers} {blockers === 1 ? "update reported a blocker" : "updates reported blockers"} during this period.</p>}
      </div>
    </aside>
  </section>;
}
