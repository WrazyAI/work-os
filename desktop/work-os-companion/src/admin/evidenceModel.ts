import {
  evidenceKind,
  evidenceKindBucket,
  type EvidenceKind,
  type EvidenceKindBucket,
} from "@wrazy/work-os-shared/evidence-kinds";
import { one, type EvidenceCoverage, type EvidenceRow, type EvidenceSummary } from "./types";

export type EvidenceTone = "observed" | "quiet" | "warn" | "danger";
export type EvidenceDirection = "inbound" | "outbound" | null;

export type EvidenceEntry =
  | { type: "group"; key: string; hour: number; direction: EvidenceDirection; rows: EvidenceRow[]; sortMs: number }
  | { type: "event"; row: EvidenceRow; sortMs: number };

export type EvidenceScreenshot = {
  id: string;
  processing_status: string;
  summary: string | null;
  confidence: number | null;
  storage_path: string | null;
  deleted_at: string | null;
  previewUrl?: string | null;
};

export function evidenceScreenshot(row: EvidenceRow): EvidenceScreenshot | null {
  return one<EvidenceScreenshot>(row.event?.screenshot);
}

export type CoverageRow = {
  key: string;
  personId: string | null;
  name: string;
  note: string;
  days: Map<string, { count: number; emails: number }>;
  total: number;
  emails: number;
};

const STATUS_TONES: Record<string, EvidenceTone> = {
  completed: "observed",
  sent: "observed",
  success: "observed",
  merged: "observed",
  opened: "observed",
  pushed: "observed",
  reviewed: "observed",
  observed: "observed",
  "no answer": "quiet",
  voicemail: "quiet",
  received: "quiet",
  open: "quiet",
  closed: "quiet",
  recorded: "quiet",
  busy: "warn",
  failed: "danger",
  failure: "danger",
  lost: "danger",
};

const STATUS_PLURALS: Record<string, string> = {
  "no answer": "no answers",
  voicemail: "voicemails",
  success: "successes",
  failure: "failures",
  completed: "completed",
  busy: "busy",
  failed: "failed",
  sent: "sent",
  open: "open",
  merged: "merged",
  opened: "opened",
  pushed: "pushed",
  reviewed: "reviewed",
  observed: "observed",
};

function capitalize(value: string) {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

export function evidenceOccurrence(row: EvidenceRow): string {
  const value = row.recorded_at || row.created_at || "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

export function evidenceShortDate(value: string): string {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function evidenceTime(row: EvidenceRow): string {
  const occurrence = evidenceOccurrence(row);
  if (!occurrence) return "—";
  return new Date(occurrence).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function evidenceDate(row: EvidenceRow): string {
  const recorded = String(row.evidence_date ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(recorded)) return recorded;
  const occurrence = evidenceOccurrence(row);
  return occurrence ? occurrence.slice(0, 10) : "Unknown";
}

export function evidenceKindOf(row: EvidenceRow): EvidenceKind {
  return evidenceKind(row.source, row.title);
}

export function evidenceDirection(row: EvidenceRow): EvidenceDirection {
  const title = String(row.title ?? "").toLowerCase();
  const summary = String(row.summary ?? "").toLowerCase();
  if (title.includes("call inbound") || summary.includes("call inbound")) return "inbound";
  if (title.includes("call outbound") || summary.includes("call outbound")) return "outbound";
  return null;
}

export function evidenceStatus(row: EvidenceRow): { label: string; tone: EvidenceTone } {
  const kind = evidenceKindOf(row);
  const title = String(row.title ?? "").toLowerCase();
  const summary = String(row.summary ?? "").toLowerCase();
  if (kind === "call") {
    const match = summary.match(/status\s+([a-z-]+)/i) ?? title.match(/status\s+([a-z-]+)/i);
    const value = match?.[1]?.toLowerCase();
    if (value) {
      const label = capitalize(value.replaceAll("_", " ").replaceAll("-", " "));
      return { label, tone: STATUS_TONES[label.toLowerCase()] ?? "quiet" };
    }
    return { label: "Recorded", tone: "quiet" };
  }
  if (kind === "email" || kind === "text") {
    if (title.includes("received") || summary.includes("received")) return { label: "Received", tone: "quiet" };
    if (title.includes("sent") || summary.includes("sent")) return { label: "Sent", tone: "observed" };
    return { label: "Recorded", tone: "quiet" };
  }
  if (kind === "context") {
    if (title.includes("won") || summary.includes("won")) return { label: "Won", tone: "observed" };
    if (title.includes("lost") || summary.includes("lost")) return { label: "Lost", tone: "danger" };
    return { label: title.includes("open") || summary.includes("open") ? "Open" : "Recorded", tone: "quiet" };
  }
  if (kind === "github") {
    if (title.startsWith("workflow success")) return { label: "Success", tone: "observed" };
    if (title.startsWith("workflow failure")) return { label: "Failure", tone: "danger" };
    if (title.startsWith("pull request opened") || title.startsWith("issue opened")) return { label: "Opened", tone: "observed" };
    if (title.startsWith("pull request merged")) return { label: "Merged", tone: "observed" };
    if (title.startsWith("pull request closed") || title.startsWith("issue closed")) return { label: "Closed", tone: "quiet" };
    if (title.startsWith("pushed ")) return { label: "Pushed", tone: "observed" };
    if (title.startsWith("review submitted")) return { label: "Reviewed", tone: "observed" };
    return { label: "Recorded", tone: "quiet" };
  }
  if (kind === "worktivity") return { label: "Observed", tone: "observed" };
  return { label: "Recorded", tone: "quiet" };
}

export function evidenceDuration(row: EvidenceRow): string | null {
  const metadata = row.event?.metadata;
  const ghl = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>).ghl : null;
  const seconds = ghl && typeof ghl === "object" ? Number((ghl as Record<string, unknown>).durationSeconds) : Number.NaN;
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const whole = Math.round(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${rest}s`;
  return `${rest}s`;
}

export function evidencePerson(row: EvidenceRow): { name: string; note: string; tone: "actor" | "context" | "unknown" } {
  if (row.person?.display_name) {
    return {
      name: row.person.display_name,
      note: row.source === "github" ? "GitHub account" : row.source === "worktivity" ? "Observed" : "Actor",
      tone: "actor",
    };
  }
  const ghl = row.ghl;
  if (row.source === "ghl" && ghl?.relation === "automation") {
    return { name: "Automation", note: "Not the employee", tone: "unknown" };
  }
  if (row.source === "ghl" && ghl?.relation === "shared_account") {
    return { name: "Shared account", note: "Not one employee", tone: "unknown" };
  }
  if (row.source === "ghl" && ghl?.assigneeLabels?.length) {
    return { name: ghl.assigneeLabels.join(", "), note: "Assigned only", tone: "context" };
  }
  if (row.source === "ghl" && ghl?.actorLabel) {
    return { name: ghl.actorLabel, note: "Not attributed", tone: "unknown" };
  }
  return { name: "Unmapped person", note: "No person mapping", tone: "unknown" };
}

/** Linked GHL evidence comes through `work_evidence` without the projected
 * `ghl` block; its provider relation still lives in the event metadata. A
 * linked row with a person is a performed action, never an unknown actor. */
export function evidenceGhlRelation(row: EvidenceRow): string | null {
  if (row.ghl?.relation) return row.ghl.relation;
  const metadata = row.event?.metadata;
  const ghl = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>).ghl : null;
  const relation = ghl && typeof ghl === "object" ? (ghl as Record<string, unknown>).relation : null;
  if (typeof relation === "string" && relation) return relation;
  if (row.source === "ghl" && row.person?.id) return "performed";
  return null;
}

export function evidenceActor(row: EvidenceRow): string {
  if (row.source !== "ghl") return row.person?.display_name ?? "Unmapped person";
  const relation = evidenceGhlRelation(row);
  if (relation === "assigned_only" || relation === "unknown") return row.ghl?.actorLabel ?? "Actor unknown";
  if (relation === "automation" || relation === "shared_account") return row.ghl?.actorLabel ?? capitalize(relation);
  if (relation === "performed" && row.person?.display_name) return row.person.display_name;
  return row.ghl?.actorLabel ?? row.person?.display_name ?? "Actor unknown";
}

export function evidenceAssignee(row: EvidenceRow): string | null {
  return row.ghl?.assigneeLabels?.length ? row.ghl.assigneeLabels.join(", ") : null;
}

export function evidenceAutomation(row: EvidenceRow): boolean {
  return evidenceGhlRelation(row) === "automation";
}

export function evidenceRelationLabel(row: EvidenceRow): string {
  const relation = evidenceGhlRelation(row);
  if (relation === "performed") return "Performed by actor";
  if (relation === "automation") return "Automation";
  if (relation === "shared_account") return "Shared account";
  if (relation === "assigned_only") return "Assigned only";
  if (relation === "observed") return "Observed";
  return "Actor unknown";
}

/** How a record came to carry a name, in words that never claim more than the
 * provider recorded. */
export function evidenceAttribution(row: EvidenceRow): string {
  if (row.source === "ghl") return evidenceRelationLabel(row);
  if (!row.person?.id) return "No person mapping";
  if (row.source === "github") return "Mapped GitHub account";
  if (row.source === "worktivity") return "Observed device activity";
  return "Linked to this person";
}

/** A correction worth showing, or null for an untouched record. */
export function evidenceCorrection(row: EvidenceRow): string | null {
  const value = row.event?.correction_status ?? "";
  return !value || value === "none" || value === "original" ? null : capitalize(value.replaceAll("_", " "));
}

export function evidenceWhoNote(row: EvidenceRow): string {
  if (evidenceKindOf(row) === "call" && evidenceDirection(row) === "inbound" && evidenceActor(row) === "Actor unknown") {
    return "The provider recorded an inbound action but named no person. It is not credited to the contact owner.";
  }
  if (evidenceGhlRelation(row) === "assigned_only") {
    return "Assigned only. The workspace shows the owner as context and does not credit the action to them.";
  }
  if (evidenceGhlRelation(row) === "automation") return "Automation is never credited to an employee.";
  if (row.source === "github") return "The GitHub account is mapped to this person. The event is attributed to that account, not to a task completion.";
  if (row.source === "worktivity") return "Observed device activity. A frame does not establish what the person was thinking, completing, or intending.";
  if (row.source !== "ghl") return "The record is linked to this person. It is not proof that any task was completed.";
  return "The actor is who the provider says performed it. Ownership is context, never proof of an action.";
}

export function evidenceContentLabel(row: EvidenceRow): string {
  if (row.ghl?.contentAvailability === "available") return "Body available in GoHighLevel";
  if (row.ghl?.contentAvailability === "on_demand") return "Body available on demand in GoHighLevel";
  if (row.source === "worktivity") return "Private retained frame";
  return "Metadata only";
}

export function evidenceStatusMix(rows: EvidenceRow[]): string {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = evidenceStatus(row).label;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const entries = [...counts.entries()].sort((left, right) => right[1] - left[1]);
  const shown = entries.slice(0, 3).map(([label, count]) => {
    const lower = label.toLowerCase();
    const plural = count === 1 ? lower : STATUS_PLURALS[lower] ?? `${lower}s`;
    return `${count} ${plural}`;
  });
  if (entries.length > 3) shown.push(`+${entries.slice(3).reduce((sum, [, count]) => sum + count, 0)} more`);
  return shown.join(" · ");
}

export function evidenceGroupStatus(rows: EvidenceRow[]): { label: string; count: number; tone: EvidenceTone } {
  const counts = new Map<string, { count: number; tone: EvidenceTone }>();
  for (const row of rows) {
    const status = evidenceStatus(row);
    const current = counts.get(status.label) ?? { count: 0, tone: status.tone };
    current.count += 1;
    counts.set(status.label, current);
  }
  const [label, value] = [...counts.entries()].sort((left, right) => right[1].count - left[1].count)[0];
  return { label, count: value.count, tone: value.tone };
}

export function groupEvidenceDays(rows: EvidenceRow[]): Array<{ date: string; rows: EvidenceRow[] }> {
  const days = new Map<string, EvidenceRow[]>();
  for (const row of rows) {
    const date = evidenceDate(row);
    const list = days.get(date) ?? [];
    list.push(row);
    days.set(date, list);
  }
  return [...days.entries()]
    .sort((left, right) => right[0].localeCompare(left[0]))
    .map(([date, dayRows]) => ({ date, rows: dayRows }));
}

function occurrenceMs(row: EvidenceRow) {
  const occurrence = evidenceOccurrence(row);
  if (!occurrence) return 0;
  const value = new Date(occurrence).getTime();
  return Number.isFinite(value) ? value : 0;
}

/** One day in the order the record reads: newest first, with repeated calls
 * from the same hour and direction kept together. */
export function groupEvidenceEntries(date: string, rows: EvidenceRow[]): EvidenceEntry[] {
  const groups = new Map<string, { hour: number; direction: EvidenceDirection; rows: EvidenceRow[] }>();
  const entries: EvidenceEntry[] = [];
  for (const row of rows) {
    if (evidenceKindOf(row) !== "call") {
      entries.push({ type: "event", row, sortMs: occurrenceMs(row) });
      continue;
    }
    const occurrence = evidenceOccurrence(row);
    const hour = occurrence ? new Date(occurrence).getHours() : 0;
    const direction = evidenceDirection(row);
    const key = `${date}-${hour}-${direction ?? "unknown"}`;
    const group = groups.get(key) ?? { hour, direction, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  for (const [key, group] of groups) {
    group.rows.sort((left, right) => occurrenceMs(right) - occurrenceMs(left));
    const sortMs = occurrenceMs(group.rows[0]!);
    entries.push({ type: "group", key, hour: group.hour, direction: group.direction, rows: group.rows, sortMs });
  }
  return entries.sort((left, right) => right.sortMs - left.sortMs);
}

export function coverageLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count < 10) return 1;
  if (count < 50) return 2;
  if (count < 100) return 3;
  return 4;
}

export function buildDateRange(from: string, to: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return [];
  const dates: string[] = [];
  const cursor = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  for (let guard = 0; guard < COVERAGE_DAY_LIMIT && cursor <= end; guard += 1) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function buildCoverageRows(
  summary: EvidenceSummary | undefined,
  people: Array<{ id: string; display_name: string }>,
  dates: string[],
): CoverageRow[] {
  const coverage: EvidenceCoverage | undefined = summary?.coverage;
  if (!coverage?.people?.length) return [];
  const names = new Map(people.map((person) => [person.id, person.display_name]));
  const rows = coverage.people.map((entry) => {
    const days = new Map<string, { count: number; emails: number }>();
    for (const day of entry.days) {
      if (dates.includes(day.date)) days.set(day.date, { count: day.count, emails: day.emails });
    }
    const values = [...days.values()];
    return {
      key: entry.personId ?? "uncredited",
      personId: entry.personId,
      name: entry.personId ? names.get(entry.personId) ?? "Unmapped person" : "Not attributed",
      note: entry.personId ? "Person" : "Unknown, assigned, automation",
      days,
      total: values.reduce((sum, value) => sum + value.count, 0),
      emails: values.reduce((sum, value) => sum + value.emails, 0),
    } satisfies CoverageRow;
  });
  return rows.sort((left, right) => {
    if (left.personId === null) return 1;
    if (right.personId === null) return -1;
    return right.total - left.total || left.name.localeCompare(right.name);
  });
}

export function coverageCell(row: CoverageRow, date: string) {
  return row.days.get(date) ?? { count: 0, emails: 0 };
}

/* Sources and filters ------------------------------------------------------ */

export const EVIDENCE_SOURCES = [
  { value: "worktivity", label: "Worktivity" },
  { value: "github", label: "GitHub" },
  { value: "ghl", label: "GoHighLevel" },
  { value: "loom", label: "Loom" },
  { value: "nifty", label: "Legacy import" },
] as const;

export function evidenceSourceLabel(source: string): string {
  const known = EVIDENCE_SOURCES.find((option) => option.value === source)?.label;
  if (known) return known;
  const text = source.replaceAll("_", " ").replaceAll("-", " ").trim();
  return text ? capitalize(text) : "Unknown source";
}

export type EvidenceKindFilter = "all" | EvidenceKindBucket;
/** A kind is null when the server gave a total but no split, and the loaded
 * rows are only part of it. */
export type EvidenceCounts = { all: number } & Record<Exclude<EvidenceKindFilter, "all">, number | null>;

export const EVIDENCE_KIND_OPTIONS: Array<{ value: EvidenceKindFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "calls", label: "Calls" },
  { value: "emails", label: "Emails" },
  { value: "texts", label: "Texts" },
  { value: "work", label: "Work" },
  { value: "context", label: "Context" },
];

export type EvidenceFilters = {
  /** Empty for everyone, or "unattributed" for records no employee is credited with. */
  personId: string;
  source: string;
  from: string;
  to: string;
  search: string;
  kind: EvidenceKindFilter;
  disputed: boolean;
};

export const UNTITLED = "Untitled record";
export const UNATTRIBUTED = "unattributed";

/** Counts for the whole filtered range. Only when a server sends no summary do
 * they fall back to the loaded rows. */
export function evidenceCounts(summary: EvidenceSummary | undefined, rows: EvidenceRow[]): EvidenceCounts {
  const counts = { all: 0, calls: 0, emails: 0, texts: 0, work: 0, context: 0 };
  const add = (kind: EvidenceKind, count: number) => { counts.all += count; counts[evidenceKindBucket(kind)] += count; };
  if (summary?.kinds?.length) for (const entry of summary.kinds) add(entry.kind, entry.count);
  else {
    const recorded = summary?.sources.reduce((sum, entry) => sum + entry.count, 0) ?? 0;
    if (recorded > rows.length) return { all: recorded, calls: null, emails: null, texts: null, work: null, context: null };
    for (const row of rows) add(evidenceKindOf(row), 1);
  }
  return counts;
}

export function evidenceMatchesKind(row: EvidenceRow, kind: EvidenceKindFilter): boolean {
  return kind === "all" || evidenceKindBucket(evidenceKindOf(row)) === kind;
}

/** What a record did, in one quiet line: direction, outcome and length for a
 * call, and who a contextual record belongs to. */
export function evidenceSubtitle(row: EvidenceRow): string {
  const kind = evidenceKindOf(row);
  const status = evidenceStatus(row);
  if (kind === "call") {
    const direction = evidenceDirection(row);
    return [direction ? capitalize(direction) : null, status.label, evidenceDuration(row)].filter(Boolean).join(" · ");
  }
  return status.label;
}

/** Work OS files provider links as plain addresses. Anything else, or a link
 * that carries a sign-in, is not offered. */
export function evidenceLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export type ScreenshotState = "none" | "deleted" | "own" | "reviewable" | "restricted";

/** Which screenshot rule a record falls under. The server decides again on
 * every request; this only keeps the page from offering what it would refuse. */
export function screenshotState(row: EvidenceRow, viewerPersonId: string): ScreenshotState {
  const shot = evidenceScreenshot(row);
  if (!shot?.id) return "none";
  if (shot.deleted_at) return "deleted";
  if (row.person?.id && viewerPersonId && String(row.person.id) === String(viewerPersonId)) return "own";
  const metadata = row.event?.metadata as Record<string, unknown> | undefined;
  return row.event?.correction_status === "disputed" || metadata?.needsReview === true ? "reviewable" : "restricted";
}

/** Provider accounts that belong to machines. They are never offered a person:
 * mapping one would credit automated work to a teammate. */
export function isAutomationLogin(login: string | null | undefined): boolean {
  return !!login && (/\[bot\]$/i.test(login) || /^(dependabot|coderabbitai|github-actions|renovate)$/i.test(login));
}

/* Folders ------------------------------------------------------------------ */

export type EvidenceFolder = {
  key: string;
  /** Null is the shared folder for records no employee is credited with. */
  personId: string | null;
  name: string;
  role: string | null;
  /** Null when the server cannot count this folder for the current filters. */
  count: number | null;
  sources: string[];
  /** Position among the paper colours, fixed by the directory so a folder keeps
   * its colour whatever is filtered. */
  paper: number;
};

export type EvidencePerson = { id: string; name: string; role: string | null };

/** One folder per person with matching records, filed by name, and the
 * uncredited records last. Counts always cover the whole range. */
export function buildEvidenceFolders(summary: EvidenceSummary | undefined, people: EvidencePerson[], kind: EvidenceKindFilter): EvidenceFolder[] {
  const directory = [...people].sort((left, right) => left.name.localeCompare(right.name));
  const position = new Map(directory.map((person, index) => [person.id, index]));
  const counted: Array<{ personId: string | null; count: number | null; sources: string[] }> = summary?.folders
    ? summary.folders.map((folder) => {
        const sources = new Map<string, number>();
        for (const entry of folder.counts) {
          if (kind !== "all" && evidenceKindBucket(entry.kind) !== kind) continue;
          sources.set(entry.source, (sources.get(entry.source) ?? 0) + entry.count);
        }
        const mix = [...sources].sort((left, right) => right[1] - left[1]);
        return { personId: folder.personId, count: mix.reduce((sum, [, count]) => sum + count, 0), sources: mix.map(([source]) => source) };
      })
    // An older server only totals each person across every kind.
    : (summary?.coverage?.people ?? []).map((entry) => ({
        personId: entry.personId,
        count: kind === "all" ? entry.days.reduce((sum, day) => sum + day.count, 0) : null,
        sources: [],
      }));
  return counted.filter((entry) => entry.count !== 0).map((entry) => {
    const person = entry.personId ? directory[position.get(entry.personId) ?? -1] : undefined;
    return {
      key: entry.personId ?? UNATTRIBUTED,
      personId: entry.personId,
      name: entry.personId ? person?.name ?? "Unmapped person" : "Not attributed",
      role: entry.personId ? person?.role ?? null : "Automation, shared accounts and unknown actors",
      count: entry.count,
      sources: entry.sources,
      paper: entry.personId ? (position.get(entry.personId) ?? 0) % 6 : -1,
    };
  }).sort((left, right) => {
    if (left.personId === null) return 1;
    if (right.personId === null) return -1;
    return left.name.localeCompare(right.name) || left.key.localeCompare(right.key);
  });
}

/* Dates -------------------------------------------------------------------- */

export const COVERAGE_DAY_LIMIT = 92;

/** Whole days between two ISO dates, counting both. */
export function daySpan(from: string, to: string): number {
  return Math.max(1, Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1);
}

export function evidenceRangeLabel(from: string, to: string, today: string): string {
  const year = (value: string) => value.slice(0, 4);
  const short = (value: string) => `${evidenceShortDate(value)}${year(value) === year(today) ? "" : `, ${year(value)}`}`;
  return from === to ? short(from) : `${year(from) === year(to) ? evidenceShortDate(from) : short(from)} – ${short(to)}`;
}
