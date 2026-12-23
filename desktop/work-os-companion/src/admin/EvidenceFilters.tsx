import type { ReactNode } from "react";
import { CalendarDays, ChevronDown, Files, Flag, Search, X } from "lucide-react";
import { isoDaysAgo, todayIso } from "./data";
import { DateRangePopup } from "./ReportRange";
import { PersonPrint } from "./DispatchArt";
import { Picker } from "./Picker";
import { AdminButton } from "./ui";
import {
  EVIDENCE_KIND_OPTIONS,
  EVIDENCE_SOURCES,
  evidenceRangeLabel,
  evidenceSourceLabel,
  UNATTRIBUTED,
  type EvidenceCounts,
  type EvidenceFilters,
  type EvidenceKindFilter,
  type EvidencePerson,
} from "./evidenceModel";

export const defaultEvidenceRange = () => ({ from: isoDaysAgo(13), to: todayIso() });

const PRESETS = [
  { label: "Today", days: 0 },
  { label: "7 days", days: 6 },
  { label: "14 days", days: 13 },
  { label: "30 days", days: 29 },
  { label: "90 days", days: 89 },
];

/** Search, employee, source and dates in one line. A section leaves out the
 * filters its record cannot answer, so no control is ever a no-op. */
export function EvidenceToolbar({ filters, people, active, placeholder = "Search title or summary", source = true, unattributed = true, children, onFilters, onClear }: {
  filters: EvidenceFilters;
  people: EvidencePerson[];
  active: boolean;
  placeholder?: string;
  source?: boolean;
  unattributed?: boolean;
  children?: ReactNode;
  onFilters: (patch: Partial<EvidenceFilters>) => void;
  onClear: () => void;
}) {
  const today = todayIso();
  const range = evidenceRangeLabel(filters.from, filters.to, today);
  const known = !filters.personId || filters.personId === UNATTRIBUTED || people.some((person) => person.id === filters.personId);
  const personOptions = [
    { value: "", label: "All people" },
    ...people.map((person) => ({ value: person.id, label: person.name, lead: <PersonPrint personId={person.id} name={person.name} /> })),
    // A linked person can be missing from the directory. Naming the filter
    // keeps it from reading as everyone.
    ...(known ? [] : [{ value: filters.personId, label: "Linked person" }]),
    ...(unattributed ? [{ value: UNATTRIBUTED, label: "Not attributed", lead: <span className="cf-face is-files"><Files size={14} aria-hidden /></span> }] : []),
  ];
  const sourceOptions = [
    { value: "", label: "All sources" },
    ...EVIDENCE_SOURCES.map((option) => ({ value: option.value as string, label: option.label as string })),
    ...(filters.source && !EVIDENCE_SOURCES.some((option) => option.value === filters.source) ? [{ value: filters.source, label: evidenceSourceLabel(filters.source) }] : []),
  ];
  return (
    <div className="cf-tools" role="search" aria-label="Filter evidence">
      <label className="dk-search">
        <Search size={16} aria-hidden />
        <input type="search" value={filters.search} aria-label="Search evidence" placeholder={placeholder} autoComplete="off" onChange={(event) => onFilters({ search: event.target.value })} />
      </label>
      <Picker ariaLabel="Employee" searchLabel="Find a person" value={!unattributed && filters.personId === UNATTRIBUTED ? "" : filters.personId} options={personOptions} onChange={(personId) => onFilters({ personId })} />
      {source ? <Picker ariaLabel="Source" value={filters.source} options={sourceOptions} onChange={(next) => onFilters({ source: next })} /> : null}
      <DateRangePopup
        from={filters.from}
        to={filters.to}
        max={today}
        onChange={onFilters}
        className="dk-picker cf-dates"
        label={`Dates: ${range}`}
        title={range}
        content={<><CalendarDays size={15} aria-hidden /><span>{range}</span><ChevronDown size={15} aria-hidden /></>}
        dialogLabel="Evidence dates"
        fromLabel="Evidence from date"
        toLabel="Evidence to date"
        presets={<div className="cf-presets" role="group" aria-label="Quick ranges">{PRESETS.map((preset) => {
          const next = { from: isoDaysAgo(preset.days), to: today };
          return <button key={preset.label} type="button" aria-pressed={filters.from === next.from && filters.to === next.to} onClick={() => onFilters(next)}>{preset.label}</button>;
        })}</div>}
      />
      {children}
      {active ? <AdminButton variant="ghost" icon={X} onClick={onClear}>Clear</AdminButton> : null}
    </div>
  );
}

/** Kinds with their counts for everything the other filters match. */
export function EvidenceKinds({ kind, counts, capped, disputed, kinds = true, onKind, onDisputed }: {
  kind: EvidenceKindFilter;
  /** Null while the counts are still being read. */
  counts: EvidenceCounts | null;
  capped: boolean;
  disputed: boolean;
  /** Coverage counts every kind together, so it offers none to choose. */
  kinds?: boolean;
  onKind: (kind: EvidenceKindFilter) => void;
  onDisputed: (disputed: boolean) => void;
}) {
  return (
    <div className="cf-kinds">
      {kinds ? <div role="group" aria-label="Evidence kind">
        {EVIDENCE_KIND_OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={kind === option.value} onClick={() => onKind(option.value)}>
            {option.label} <span>{counts ? `${counts[option.value].toLocaleString("en-US")}${capped ? "+" : ""}` : "–"}</span>
          </button>
        ))}
      </div> : null}
      <button type="button" className="cf-disputed" aria-pressed={disputed} onClick={() => onDisputed(!disputed)}><Flag size={14} aria-hidden /> Disputed only</button>
    </div>
  );
}
