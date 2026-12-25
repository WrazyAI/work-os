import { useState } from "react";
import { CalendarDays, ChevronDown, Filter } from "lucide-react";
import { formatWorkOsRange } from "../dateFormat";
import type { DateSpan } from "../PaperCalendar";
import { PaperRangePicker } from "../PaperDatePicker";
import { isoDaysAgo, todayIso } from "./data";

const quickRanges = () => {
  const to = todayIso();
  return [
    { label: "Today", from: to, to },
    { label: "Last 7 days", from: isoDaysAgo(6), to },
    { label: "Last 30 days", from: isoDaysAgo(30), to },
  ];
};

/** The queue's dates: an icon-only filter button beside the status views, or a
 * row that shows them inside the Filters sheet (`named`). The button names its
 * dates and wears a dot while they are not the last 30 days. */
export function ReportRangeControl({ from, to, onChange, named = false }: DateSpan & {
  onChange: (range: DateSpan) => void;
  named?: boolean;
}) {
  // Kept from the first render, so midnight never fakes an applied filter.
  const [presets] = useState(quickRanges);
  const range = formatWorkOsRange(from, to);
  const standard = from === presets[2].from && to === presets[2].to;
  return <PaperRangePicker
    from={from}
    to={to}
    onChange={onChange}
    max={presets[2].to}
    presets={presets}
    className={named ? `dk-picker${standard ? "" : " is-set"}` : `admin-range-button${standard ? "" : " is-active"}`}
    label={`Filter reports by date range: ${range}`}
    title={range}
    panelLabel="Report dates"
  >{named ? <><CalendarDays size={15} aria-hidden /><span>{standard ? "Last 30 days" : range}</span><ChevronDown size={15} aria-hidden /></> : <Filter size={16} aria-hidden />}</PaperRangePicker>;
}
