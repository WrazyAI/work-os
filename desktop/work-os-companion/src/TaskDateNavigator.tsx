import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatWorkOsDate, formatWorkOsFullDate, shiftWorkOsDate } from "./dateFormat";
import { PaperDatePicker } from "./PaperDatePicker";

export function TaskDateNavigator({ currentDate, selectedDate, onDate }: {
  currentDate: string;
  selectedDate: string;
  onDate: (date: string) => void | Promise<void>;
}) {
  if (!currentDate || !selectedDate) return null;

  return <nav className="date-navigator" aria-label="Tasks date navigation">
    {selectedDate !== currentDate && <button type="button" className="task-return" aria-label="Back to today" onClick={() => void onDate(currentDate)}>Today</button>}
    <button type="button" aria-label="Previous day" onClick={() => void onDate(shiftWorkOsDate(selectedDate, -1))}><ChevronLeft size={16} aria-hidden="true" /></button>
    <PaperDatePicker
      value={selectedDate}
      onChange={(next) => { if (next && next !== selectedDate) void onDate(next); }}
      label="Workspace date"
      max={currentDate}
      today={currentDate}
      showIcon
      triggerClassName="task-date-trigger"
      triggerContent={<span className="task-date-label" title={formatWorkOsFullDate(selectedDate)}>{formatWorkOsDate(selectedDate)}</span>}
    />
    <button type="button" aria-label="Next day" disabled={selectedDate >= currentDate} onClick={() => void onDate(shiftWorkOsDate(selectedDate, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
  </nav>;
}
