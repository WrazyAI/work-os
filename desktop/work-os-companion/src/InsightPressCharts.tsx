import { memo, useRef, type CSSProperties, type PointerEvent } from "react";
import { dailyPlanProgress, formatInsightDayHeading, formatInsightDuration, formatInsightMetricValue, insightMetricValue, INSIGHT_METRICS, type InsightMetricKey } from "./insights";
import type { InsightDay } from "./types";

/** Static engraved guilloche rosette. Memoized with no props so selecting a
 * different day only updates the progress ring, never the 72 ellipses. */
const SealEngraving = memo(function SealEngraving() {
  return (
    <>
      {Array.from({ length: 72 }, (_, index) => (
        <ellipse
          key={index}
          transform={`rotate(${5 * index})`}
          cx="26"
          cy="0"
          rx="71"
          ry="40"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.05"
        />
      ))}
    </>
  );
});

export function Seal({
  percent,
  label,
  className = "",
}: {
  percent: number | null;
  label?: string;
  className?: string;
}) {
  const value = percent === null ? null : Math.max(0, Math.min(100, Math.round(percent)));
  const accessibleLabel = label ?? (value === null ? "No plan progress recorded" : `${value}% plan progress`);
  return (
    <div className={`ip-seal${className ? ` ${className}` : ""}`} role="img" aria-label={accessibleLabel}>
      <svg viewBox="-105 -105 210 210" aria-hidden="true" focusable="false">
        <SealEngraving />
        <circle r="62" className="ip-seal-stock" fill="var(--press-stock)" stroke="currentColor" strokeWidth="1.5" />
        <circle r="56" className="ip-seal-track" fill="none" stroke="currentColor" strokeWidth="4" opacity="0.16" />
        {value !== null ? (
          <circle
            className="ip-seal-ring"
            r="56"
            fill="none"
            stroke="currentColor"
            pathLength="100"
            strokeDasharray={`${value} 100`}
            strokeWidth="4"
            transform="rotate(-90)"
          />
        ) : null}
      </svg>
      <b aria-hidden="true">{value === null ? "—" : <>{value}<sup>%</sup></>}</b>
    </div>
  );
}

export function Barcode() {
  return <div className="ip-barcode" aria-hidden="true" />;
}

function formatChartValue(value: number, metric: InsightMetricKey): string {
  if (metric !== "session") return String(Math.max(0, Math.round(value)));
  if (value <= 0) return "0m";
  if (value >= 3600) return `${(value / 3600).toFixed(1).replace(/\.0$/, "")}h`;
  return `${Math.round(value / 60)}m`;
}

function formatMetricAria(value: number, metric: InsightMetricKey): string {
  if (metric === "tasks") return `${formatInsightMetricValue(value, metric)} ${value === 1 ? "task" : "tasks"} completed`;
  if (metric === "session") return `${formatInsightDuration(value)} in sessions`;
  return `${formatInsightMetricValue(value, metric)} ${value === 1 ? "check-in" : "check-ins"}`;
}

function planSummary(day: InsightDay): string {
  const plan = dailyPlanProgress(day);
  if (plan.state === "none") return "No plan recorded";
  if (plan.state === "empty") return "No planned tasks";
  return `${plan.completed} of ${plan.planned} (${plan.percent}%)`;
}

/** The Press daily chart. Bars stay in the same DOM across selection changes so
 * only height transitions and the selected ink fill change; entrance motion
 * runs once when the range mounts. */
export function MetricDayChart({
  days,
  metric,
  selectedDate,
  onSelect,
}: {
  days: InsightDay[];
  metric: InsightMetricKey;
  selectedDate: string;
  onSelect: (date: string) => void;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  if (!days.length) return null;
  const metricLabel = INSIGHT_METRICS.find((item) => item.key === metric)?.label ?? "Value";
  const values = days.map((day) => insightMetricValue(day, metric));
  const peak = Math.max(1, ...values);
  const dense = days.length > 7;
  const selectedIndex = Math.max(0, days.findIndex((day) => day.date === selectedDate));
  const activeIndex = days.findIndex((day) => day.date === selectedDate) >= 0 ? selectedIndex : days.length - 1;

  const move = (next: number) => {
    const clamped = Math.max(0, Math.min(days.length - 1, next));
    const target = days[clamped];
    if (!target) return;
    onSelect(target.date);
    groupRef.current?.querySelectorAll<HTMLButtonElement>("button[data-day-index]")[clamped]?.focus();
  };

  // Thirty bars are too narrow to tap one by one, so a finger can slide across
  // them and the nearest day follows. Mouse and seven-day charts keep plain clicks.
  const scrub = (event: PointerEvent<HTMLDivElement>) => {
    if (!dense || event.pointerType === "mouse" || !event.buttons) return;
    const buttons = groupRef.current?.querySelectorAll<HTMLButtonElement>("button[data-day-index]");
    if (!buttons?.length) return;
    const left = buttons[0]!.getBoundingClientRect().left;
    const width = buttons[buttons.length - 1]!.getBoundingClientRect().right - left;
    if (width <= 0) return;
    const index = Math.max(0, Math.min(days.length - 1, Math.floor(((event.clientX - left) / width) * days.length)));
    if (days[index]!.date !== selectedDate) onSelect(days[index]!.date);
  };

  return (
    <div
      ref={groupRef}
      className={`ip-plot${dense ? " ip-plot-many" : ""}`}
      role="group"
      aria-label={`${metricLabel} by day. Use arrow keys, Home and End to choose a day.`}
      onPointerDown={scrub}
      onPointerMove={scrub}
      onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Home") move(0);
        else if (event.key === "End") move(days.length - 1);
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") move(activeIndex - 1);
        else move(activeIndex + 1);
      }}
    >
      {days.map((day, index) => {
        const value = values[index]!;
        const active = index === activeIndex;
        const percent = (value / peak) * 100;
        const showLabel = dense
          ? active || ((index === 0 || index === days.length - 1 || index % 5 === 0) && Math.abs(index - activeIndex) > 2)
          : true;
        const visibleLabel = dense
          ? showLabel ? String(Number(day.date.slice(-2))) : ""
          : new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day.date}T12:00:00Z`));
        return (
          <button
            key={day.date}
            type="button"
            data-day-index={index}
            data-date={day.date}
            className={`ip-day-button${active ? " is-active" : ""}`}
            tabIndex={active ? 0 : -1}
            aria-pressed={active}
            aria-label={`${formatInsightDayHeading(day.date)}, ${day.date.slice(0, 4)}: ${formatMetricAria(value, metric)}`}
            onClick={() => onSelect(day.date)}
            style={{ "--pct": `${percent}%`, "--bar-height": `${Math.max(1.5, percent * 0.84)}%` } as CSSProperties}
          >
            <span className="ip-column" aria-hidden="true">
              {!dense ? <b className="ip-value">{formatChartValue(value, metric)}</b> : null}
              <i className="ip-bar" />
            </span>
            <span className="ip-day-label" aria-hidden="true">{visibleLabel}</span>
          </button>
        );
      })}
      <div className="ip-sr-only">
      <table>
        <caption>{metricLabel} by day for {formatInsightDayHeading(days[0]!.date)}, {days[0]!.date.slice(0, 4)} to {formatInsightDayHeading(days.at(-1)!.date)}, {days.at(-1)!.date.slice(0, 4)}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Tasks completed</th>
            <th scope="col">Session time</th>
            <th scope="col">Check-ins</th>
            <th scope="col">Plan progress</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <th scope="row">{formatInsightDayHeading(day.date)}, {day.date.slice(0, 4)}</th>
              <td>{day.tasksCompleted}</td>
              <td>{formatInsightDuration(day.observedSeconds)}</td>
              <td>{day.updates}</td>
              <td>{planSummary(day)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
