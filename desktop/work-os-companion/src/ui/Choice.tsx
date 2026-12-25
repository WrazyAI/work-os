import { useRef, type KeyboardEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { taskViewTabIndex } from "../taskViewTabs";
import "./look.css";

export interface Choice<Id extends string> {
  id: Id;
  label: string;
  count?: number | string;
  /** What the count counts, for screen readers, when the label does not say it. */
  countLabel?: string;
  icon?: LucideIcon;
  disabled?: boolean;
}
interface ChoiceProps<Id extends string> { label: string; items: readonly Choice<Id>[]; value: Id; onChange: (id: Id) => void }

/** One tab stop; arrows, Home and End move and choose. */
function useRoving<Id extends string>(items: readonly Choice<Id>[], onChange: (id: Id) => void) {
  const nodes = useRef<Array<HTMLButtonElement | null>>([]);
  return (index: number) => ({
    ref: (node: HTMLButtonElement | null) => { nodes.current[index] = node; },
    onKeyDown: (event: KeyboardEvent) => {
      const next = taskViewTabIndex(index, event.key, items.length);
      if (next === null) return;
      event.preventDefault();
      onChange(items[next]!.id);
      requestAnimationFrame(() => nodes.current[next]?.focus());
    },
  });
}

/** Underlined. Changes what the page shows. One panel: its id is `panelId` and a
 * tab's id is `<panelId>-tab-<id>`. A panel for each tab: `<panelPrefix>-<id>`,
 * and the tab adds `-tab`. */
export function Tabs<Id extends string>({ label, items, value, onChange, panelId, panelPrefix }: ChoiceProps<Id> & ({ panelId: string; panelPrefix?: undefined } | { panelId?: undefined; panelPrefix: string })) {
  const roving = useRoving(items, onChange);
  return <div className="ui-tabs" role="tablist" aria-label={label}>
    {items.map(({ id, label: name, count, countLabel }, index) => <button key={id} type="button" role="tab" id={panelPrefix ? `${panelPrefix}-${id}-tab` : `${panelId}-tab-${id}`} aria-controls={panelPrefix ? `${panelPrefix}-${id}` : panelId} aria-selected={value === id} tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)} {...roving(index)}>
      {name}{count !== undefined && " "}{count !== undefined && <em>{count}{countLabel && <span className="sr-only"> {countLabel}</span>}</em>}
    </button>)}
  </div>;
}

/** Filled ink pill with a count. Narrows one list. */
export function Filters<Id extends string>({ label, items, value, onChange }: ChoiceProps<Id>) {
  return <div className="ui-filters" role="group" aria-label={label}>
    {items.map(({ id, label: name, count, countLabel }) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
      {name}{count !== undefined && " "}{count !== undefined && <em>{count}{countLabel && <span className="sr-only"> {countLabel}</span>}</em>}
    </button>)}
  </div>;
}

/** Filled segment. Shows the same data another way. With an icon, the words are its name. */
export function ViewSwitch<Id extends string>({ label, items, value, onChange }: ChoiceProps<Id>) {
  const roving = useRoving(items, onChange);
  return <div className="ui-switch" role="radiogroup" aria-label={label}>
    {items.map(({ id, label: name, icon: Icon, disabled }, index) => <button key={id} type="button" role="radio" disabled={disabled} aria-checked={value === id} tabIndex={value === id ? 0 : -1} aria-label={Icon ? name : undefined} title={Icon ? name : undefined} onClick={() => onChange(id)} {...roving(index)}>
      {Icon ? <Icon size={17} aria-hidden="true" /> : name}
    </button>)}
  </div>;
}
