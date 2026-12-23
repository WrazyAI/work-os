"use client";
import type { ComponentType, CSSProperties } from "react";
import type { WorkArrangementProposal } from "../work-arrangement";

export type ArrangementDraft = Omit<WorkArrangementProposal, "arrangement" | "breaks"> & {
  arrangement?: WorkArrangementProposal["arrangement"];
  breaks?: WorkArrangementProposal["breaks"];
};
export type WorkTimeInputProps = { label: string; value: string; disabled?: boolean; onChange: (value: string) => void };

function DefaultTimeInput({ value, disabled, onChange }: WorkTimeInputProps) {
  return <input className="work-arrangement-input" disabled={disabled} type="time" value={value} onChange={(event) => onChange(event.target.value)} />;
}
const group: CSSProperties = { border: 0, padding: 0, margin: 0, minWidth: 0, display: "grid", gap: 10 };
const action: CSSProperties = { minHeight: 40, padding: "8px 12px", border: "1px solid currentColor", borderRadius: 8, background: "transparent", color: "inherit", font: "inherit" };

/** The same accessible work-pattern controls in onboarding, Settings, and
 * administrator review. Scheduled breaks remain a full add/remove list so a
 * legacy or scheduled schedule never loses a window to this control. A host
 * may supply its own time input; the value stays an HH:MM string. */
export function WorkArrangementFields({ value, onChange, disabled = false, authoritativeBreaks = false, TimeInput = DefaultTimeInput }: {
  value: ArrangementDraft; onChange: (next: ArrangementDraft) => void; disabled?: boolean; authoritativeBreaks?: boolean;
  TimeInput?: ComponentType<WorkTimeInputProps>;
}) {
  const flexible = value.arrangement === "flexible";
  const breaks = value.breaks ?? [];
  const days = value.daysOfWeek ?? [];
  const patch = (next: Partial<ArrangementDraft>) => onChange({ ...value, ...next });
  const setBreak = (index: number, next: Partial<{ start: string; end: string }>) => {
    patch({ breaks: breaks.map((item, itemIndex) => itemIndex === index ? { ...item, ...next } : item) });
  };
  return <div className="work-arrangement-fields">
    <fieldset disabled={disabled} className="work-arrangement-group">
      <legend>Work arrangement</legend>
      <label className="work-arrangement-choice"><input name="work-os-arrangement" type="radio" checked={!flexible} onChange={() => patch({ arrangement: "scheduled", shiftStart: value.shiftStart || "09:00", shiftEnd: value.shiftEnd || "17:00" })} /> Scheduled hours</label>
      <label className="work-arrangement-choice"><input name="work-os-arrangement" type="radio" checked={flexible} onChange={() => patch({ arrangement: "flexible" })} /> Contractor / flexible hours</label>
    </fieldset>
    <fieldset disabled={disabled} className="work-arrangement-group">
      <legend>Working days</legend>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, index) => <label className="work-arrangement-day" key={day}>
          <input type="checkbox" checked={days.includes(index)} onChange={() => patch({ daysOfWeek: days.includes(index) ? days.filter((item) => item !== index) : [...days, index].sort() })} /> {day}
        </label>)}
      </div>
    </fieldset>
    {flexible ? <p style={{ margin: 0 }}>Your workdays are fixed. Choose when to work on those days; no shift times or required number of hours are set.</p> : <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(135px,1fr))", gap: 12 }}>
        <label style={group}>Shift starts<TimeInput label="Shift starts" disabled={disabled} value={value.shiftStart ?? ""} onChange={(shiftStart) => patch({ shiftStart })} /></label>
        <label style={group}>Shift ends<TimeInput label="Shift ends" disabled={disabled} value={value.shiftEnd ?? ""} onChange={(shiftEnd) => patch({ shiftEnd })} /></label>
      </div>
      {!authoritativeBreaks && <fieldset disabled={disabled} className="work-arrangement-group">
        <legend>Break windows</legend>
        {breaks.length ? breaks.map((item, index) => <div key={index} style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 8 }}>
          <label style={group}>Break {index + 1} starts<TimeInput label={`Break ${index + 1} starts`} disabled={disabled} value={item.start} onChange={(start) => setBreak(index, { start })} /></label>
          <label style={group}>Break {index + 1} ends<TimeInput label={`Break ${index + 1} ends`} disabled={disabled} value={item.end} onChange={(end) => setBreak(index, { end })} /></label>
          <button type="button" style={action} aria-label={`Remove break ${index + 1}`} onClick={() => patch({ breaks: breaks.filter((_, itemIndex) => itemIndex !== index) })}>Remove</button>
        </div>) : <p style={{ margin: 0 }}>No break windows added.</p>}
        <button type="button" style={{ ...action, justifySelf: "start" }} onClick={() => patch({ breaks: [...breaks, { start: "12:00", end: "12:30" }] })}>Add break</button>
      </fieldset>}
    </div>}
  </div>;
}
