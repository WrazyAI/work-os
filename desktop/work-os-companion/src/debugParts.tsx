import { type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { SettingsSwitch } from "./SettingsSwitch";

/** The debugger's few parts. A page is one sheet; a sheet is groups; a group is
 * rows with the name on the left and its control on the right. */
export function DebugGroup({ title, note, action, id, children }: { title: string; note?: ReactNode; action?: ReactNode; id?: string; children?: ReactNode }) {
  return <section className="debug-group">
    <header className="debug-group-head"><div><h2 id={id}>{title}</h2>{note && <p>{note}</p>}</div>{action}</header>
    {children}
  </section>;
}

export function DebugToggle({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="debug-row"><span className="debug-row-name"><strong>{label}</strong>{note && <small>{note}</small>}</span><SettingsSwitch label={label} checked={checked} onChange={onChange} /></label>;
}

type Option<T extends string> = { value: T; label: string };

export function DebugSelect<T extends string>({ label, note, value, options, disabled, onChange }: { label: string; note?: string; value: T; options: Array<Option<T>>; disabled?: boolean; onChange: (value: T) => void }) {
  return <label className="debug-row"><span className="debug-row-name"><strong>{label}</strong>{note && <small>{note}</small>}</span>
    <span className="debug-select"><select aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as T)}>{options.map((option) => <option key={option.value || "auto"} value={option.value}>{option.label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></span>
  </label>;
}

/** Two or three short choices, all in view. */
export function DebugChoice<T extends string>({ label, note, value, options, onChange }: { label: string; note?: string; value: T; options: Array<Option<T> & { disabled?: boolean }>; onChange: (value: T) => void }) {
  return <div className="debug-row"><span className="debug-row-name"><strong>{label}</strong>{note && <small>{note}</small>}</span>
    <span className="debug-choice" role="group" aria-label={label}>{options.map((option) => <button key={option.value} type="button" aria-pressed={option.value === value} disabled={option.disabled} onClick={() => onChange(option.value)}>{option.label}</button>)}</span>
  </div>;
}
