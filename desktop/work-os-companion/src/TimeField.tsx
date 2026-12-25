import { Clock3 } from "lucide-react";
import { formatWorkOsClock } from "./dateFormat";

const pad = (value: number) => String(value).padStart(2, "0");

const COMMON_TIMES = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2);
  const minutes = (index % 2) * 30;
  return {
    value: `${pad(hours)}:${pad(minutes)}`,
    label: formatWorkOsClock(index * 30),
  };
});

/** A time typed to the minute, with a list of half hours beside it. Both edit
 * the same HH:MM value; a time off the half hour stays exactly as typed. */
export function TimeField({ label, value, disabled, onChange }: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const listed = COMMON_TIMES.some((time) => time.value === value);
  return <span className="time-field">
    <input className="work-arrangement-input" type="time" aria-label={label} disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)} />
    <span className="time-field-list">
      <Clock3 size={16} aria-hidden="true" />
      <select aria-label={`${label}, choose from a list`} disabled={disabled} value={listed ? value : ""} onChange={(event) => { if (event.target.value) onChange(event.target.value); }}>
        {listed ? null : <option value="" disabled hidden>Choose a time</option>}
        {COMMON_TIMES.map((time) => <option key={time.value} value={time.value}>{time.label}</option>)}
      </select>
    </span>
  </span>;
}
