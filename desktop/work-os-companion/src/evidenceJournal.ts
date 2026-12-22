import { isEmployeeAttachedEvidence, taskEvidenceFromRow, type TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import { formatWorkOsDate, formatWorkOsTime } from "./dateFormat";

/**
 * The employee Evidence journal's record model.
 *
 * The day payload carries raw `work_evidence` rows from very different writers
 * (webhooks, Worktivity syncs, task uploads, agents, legacy imports). This
 * module is the one place that decides what each row may claim: which source
 * recorded it, whether the employee did it, and when it happened. Anything the
 * row does not say stays unsaid.
 */

export type EvidenceRow = Record<string, any>;
export type EvidenceCategory = "work" | "recordings" | "activity";
export type EvidenceFilter = "all" | EvidenceCategory;
export type EvidenceOrder = "newest" | "oldest";
/** The printed stock a record uses. Unknown and legacy sources share `other`. */
export type EvidenceStock = "github" | "loom" | "worktivity" | "tasks" | "other";

export type EvidenceTime =
  | { kind: "at"; iso: string }
  /** A daily total. Its stored noon timestamp is synthetic and never shown. */
  | { kind: "all-day" }
  | { kind: "unknown" };

export type EvidenceAttributionKind = "performed" | "automated" | "context" | "recorded";

export interface EvidenceRecord {
  id: string;
  /** 1-based position in the day's own order, unaffected by search or sort. */
  number: number;
  source: string;
  sourceLabel: string;
  stock: EvidenceStock;
  category: EvidenceCategory;
  typeLabel: string;
  title: string;
  summary: string;
  time: EvidenceTime;
  /** When the row reached Work OS, which can be later than the event. */
  addedAt: string | null;
  attribution: { kind: EvidenceAttributionKind; label: string; note: string };
  correction: { label: string; note: string } | null;
  repository: string | null;
  link: { href: string; label: string } | null;
  attachment: TaskEvidenceRecord | null;
  task: { id: string; title: string } | null;
  activity: { totalMinutes: number; apps: Array<{ name: string; minutes: number }> } | null;
}

export const EVIDENCE_FILTERS: Array<{ id: EvidenceFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "work", label: "Work" },
  { id: "recordings", label: "Recordings" },
  { id: "activity", label: "Activity" },
];

/** The day route returns at most this many rows. */
export const EVIDENCE_DAY_LIMIT = 200;

const SOURCE_LABELS: Record<string, string> = {
  github: "GitHub",
  loom: "Loom",
  worktivity: "Worktivity",
  ghl: "GoHighLevel",
  manual: "Work OS",
  agent: "Agent",
  nifty: "Legacy import",
  crm: "CRM",
  media: "Media",
};

const GITHUB_EVENTS: Record<string, string> = {
  push: "Push",
  pull_request: "Pull request",
  pull_request_review: "Pull request review",
  workflow_run: "Workflow run",
  deployment_status: "Deployment",
  issues: "Issue",
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const object = (value: unknown): Record<string, any> => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {});
/** The database shim can return a to-one relation as a one-element array. */
const embedded = (value: unknown) => object(Array.isArray(value) ? value[0] : value);
const validIso = (value: unknown) => {
  const iso = text(value);
  return iso && !Number.isNaN(Date.parse(iso)) ? iso : null;
};

export function evidenceLocalDate(iso: string, timezone?: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
    const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return iso.slice(0, 10);
  }
}

/** Only web links leave the app. A relative path here is the authenticated file
 * route and a `javascript:` or `file:` value is never legitimate evidence. */
export function safeEvidenceUrl(value: unknown): string | null {
  const raw = text(value);
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function sourceLabel(source: string) {
  if (SOURCE_LABELS[source]) return SOURCE_LABELS[source]!;
  if (!source) return "Unknown source";
  const words = source.replace(/[_-]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Webhook titles arrive as "Pull request merged: Client portal". The event is
 * the type and the rest is the title, so neither repeats the other. */
function githubHeadline(rawTitle: string, event: string) {
  const match = /^(Pull request review [^:]{1,30}|Pull request [^:]{1,30}|Workflow [^:]{1,30}|Issue [^:]{1,30}):\s+(\S[\s\S]*)$/i.exec(rawTitle);
  if (match) return { typeLabel: match[1]!.replace(/_/g, " "), title: match[2]!.trim() };
  if (/^Pushed\b/i.test(rawTitle)) return { typeLabel: "Push", title: rawTitle };
  if (/^Deployment\b/i.test(rawTitle)) return { typeLabel: "Deployment", title: rawTitle };
  return { typeLabel: GITHUB_EVENTS[event] ?? "Code activity", title: rawTitle };
}

function githubAttribution(event: string, action: string, typeLabel: string): EvidenceRecord["attribution"] {
  const type = typeLabel.toLowerCase();
  if (event === "workflow_run" || event === "deployment_status" || type.startsWith("workflow") || type === "deployment") {
    return { kind: "automated", label: "Automated", note: "GitHub ran this automatically. It isn’t work you performed." };
  }
  if (event === "pull_request_review" || type.startsWith("pull request review")) {
    return { kind: "performed", label: "By you", note: "GitHub recorded this review from your account." };
  }
  if (event === "pull_request" || type.startsWith("pull request")) {
    // The webhook files every pull request event under its author, so only an
    // opening is certainly the employee's own action.
    if (action === "opened" || type === "pull request opened") return { kind: "performed", label: "By you", note: "GitHub recorded this pull request from your account." };
    return { kind: "recorded", label: "On your pull request", note: "GitHub files this under the pull request’s author. It doesn’t show who took the action." };
  }
  if (event === "push" || type === "push") {
    // Filed under the head commit's author, or the sender when it names none.
    return { kind: "recorded", label: "Linked to you", note: "GitHub links a push to its latest commit’s author. It doesn’t show who pushed it." };
  }
  if (event === "issues" || type.startsWith("issue")) return { kind: "performed", label: "By you", note: "GitHub recorded this from your account." };
  return { kind: "recorded", label: "Recorded by GitHub", note: "GitHub linked this record to your account." };
}

function ghlAttribution(relation: string, observation: boolean): EvidenceRecord["attribution"] {
  if (observation) return { kind: "context", label: "Context", note: "A snapshot from GoHighLevel. It isn’t a completed action." };
  if (relation === "performed") return { kind: "performed", label: "By you", note: "GoHighLevel recorded this action from your account." };
  if (relation === "automation") return { kind: "automated", label: "Automated", note: "A GoHighLevel automation did this. It isn’t work you performed." };
  if (relation === "shared_account") return { kind: "recorded", label: "Shared account", note: "This came from a shared GoHighLevel account, so it doesn’t show who acted." };
  if (relation === "assigned_only") return { kind: "recorded", label: "Assigned to you", note: "The record is assigned to you. It doesn’t show who acted." };
  return { kind: "recorded", label: "Recorded by GoHighLevel", note: "GoHighLevel didn’t say who took this action." };
}

/** `employeeAttached` only says the file counts for the task. Agents and
 * administrators write it too, and `origin` records which of them attached it. */
function attachmentAttribution(origin: string): EvidenceRecord["attribution"] {
  if (origin === "task_completion") return { kind: "performed", label: "Attached by you", note: "You attached this file to your task. It hasn’t been reviewed here." };
  if (origin === "agent_evidence") return { kind: "recorded", label: "Attached by an agent", note: "An agent attached this file to your task. It isn’t confirmation from you." };
  if (origin === "admin_task_evidence") return { kind: "recorded", label: "Attached for you", note: "An administrator attached this file to your task." };
  return { kind: "recorded", label: "Attached to your task", note: "The record doesn’t say who attached this file." };
}

function correctionOf(status: string): EvidenceRecord["correction"] {
  if (status === "corrected") return { label: "Corrected", note: "This record was corrected after it was first saved." };
  if (status === "disputed") return { label: "Disputed", note: "This record is disputed and hasn’t been settled." };
  if (status === "retracted") return { label: "Retracted", note: "This record was withdrawn. Don’t rely on it." };
  return null;
}

function activityOf(metrics: Record<string, any>): EvidenceRecord["activity"] {
  const totalMinutes = Number(metrics.totalMinutes);
  if (metrics.totalMinutes == null || !Number.isFinite(totalMinutes) || totalMinutes < 0) return null;
  // The stored rows also carry a provider productivity rating. It is dropped
  // here so no surface can turn activity context into a score.
  const apps = (Array.isArray(metrics.topApps) ? metrics.topApps : [])
    .map((app: unknown) => ({ name: text(object(app).name), minutes: Math.round(Number(object(app).minutes)) }))
    .filter((app) => app.name && Number.isFinite(app.minutes) && app.minutes > 0);
  return { totalMinutes: Math.round(totalMinutes), apps };
}

function timeOf(row: EvidenceRow, input: { source: string; event: Record<string, any>; dailyTotal: boolean; timezone?: string | undefined }): EvidenceTime {
  if (input.dailyTotal) return { kind: "all-day" };
  const occurred = validIso(input.event.occurred_at) ?? validIso(row.occurred_at);
  if (occurred) return { kind: "at", iso: occurred };
  // Records written inside Work OS happen when they are saved. An import or a
  // provider row without an event time does not, so it stays undated.
  const savedHere = ["manual", "agent", "loom"].includes(input.source) && !row.evidence_event_id;
  const created = savedHere ? validIso(row.created_at) : null;
  const day = text(row.evidence_date).slice(0, 10);
  if (created && (!day || created.slice(0, 10) === day || evidenceLocalDate(created, input.timezone) === day)) return { kind: "at", iso: created };
  return { kind: "unknown" };
}

function recordFromRow(row: EvidenceRow, timezone?: string): Omit<EvidenceRecord, "number"> | null {
  const id = text(row.id) || (typeof row.id === "number" ? String(row.id) : "");
  if (!id) return null;
  const source = text(row.source).toLowerCase();
  const label = sourceLabel(source);
  const metrics = object(row.metrics);
  const event = embedded(row.event);
  const metadata = object(event.metadata);
  const rawTitle = text(row.title);
  const observation = source === "worktivity" || (text(event.evidence_class) || text(metrics.evidenceClass)) === "activity_observation";
  const activity = source === "worktivity" ? activityOf(metrics) : null;
  const dailyTotal = source === "worktivity" && (!!activity || /^Worktivity activity\b/i.test(rawTitle));
  const attachment = isEmployeeAttachedEvidence(row) ? taskEvidenceFromRow(row) : null;
  const task = embedded(row.task);
  const taskId = text(task.id) || text(row.task_id);
  const href = attachment ? null : safeEvidenceUrl(row.url);

  let typeLabel: string;
  let title = rawTitle;
  let attribution: EvidenceRecord["attribution"];
  let stock: EvidenceStock = "other";
  if (source === "github") {
    stock = "github";
    const headline = githubHeadline(rawTitle, text(metadata.event));
    typeLabel = headline.typeLabel;
    title = headline.title;
    attribution = githubAttribution(text(metadata.event), text(metadata.action), typeLabel);
  } else if (source === "loom") {
    stock = "loom";
    typeLabel = "Recording";
    attribution = row.evidence_event_id
      ? { kind: "recorded", label: "Added automatically", note: "Loom sent this recording. It hasn’t been reviewed." }
      : { kind: "recorded", label: "Link added in Work OS", note: "The link was added to your record. Its contents haven’t been reviewed." };
  } else if (source === "worktivity") {
    stock = "worktivity";
    typeLabel = dailyTotal ? "Daily app activity" : "Activity context";
    if (dailyTotal) title = "App and site activity";
    else if (/^Worktivity screenshot context$/i.test(rawTitle)) title = "Screen activity summary";
    attribution = { kind: "context", label: "Context", note: "App use gives context. It doesn’t confirm that a task was completed." };
  } else if (source === "ghl") {
    typeLabel = observation ? "CRM snapshot" : "CRM activity";
    attribution = ghlAttribution(text(metrics.relation), observation);
  } else if (attachment) {
    stock = "tasks";
    typeLabel = "File attached to a task";
    // The type already says what this is, so the title is the task itself.
    title = rawTitle.replace(/\s+—\s+completion evidence$/i, "");
    attribution = attachmentAttribution(text(metrics.origin));
  } else if (source === "agent" || metrics.origin === "agent_progress" || metrics.origin === "agent_evidence") {
    stock = "tasks";
    typeLabel = taskId ? "Task update" : "Update";
    title = rawTitle.replace(/^Progress:\s+(?=\S)/i, "");
    attribution = { kind: "recorded", label: "Logged by an agent", note: "An agent logged this on your record. It isn’t confirmation from you." };
  } else if (source === "manual") {
    stock = "tasks";
    typeLabel = taskId ? "Task update" : "Added record";
    title = rawTitle.replace(/^Progress:\s+(?=\S)/i, "");
    attribution = { kind: "recorded", label: "Added in Work OS", note: "This was added to your record in Work OS." };
  } else {
    typeLabel = source === "nifty" ? "Imported record" : observation ? "Activity context" : "Record";
    attribution = observation
      ? { kind: "context", label: "Context", note: "This gives context. It doesn’t confirm that a task was completed." }
      : { kind: "recorded", label: `From ${label}`, note: "This source doesn’t say who took the action." };
  }

  return {
    id,
    source,
    sourceLabel: label,
    stock,
    category: source === "loom" ? "recordings" : observation ? "activity" : "work",
    typeLabel,
    title: title || "Untitled record",
    summary: text(row.summary),
    time: timeOf(row, { source, event, dailyTotal, timezone }),
    addedAt: validIso(row.created_at),
    attribution,
    correction: correctionOf(text(event.correction_status)),
    repository: source === "github" ? text(metadata.repository) || null : null,
    link: href ? { href, label: source === "loom" ? "Open in Loom" : SOURCE_LABELS[source] && source !== "manual" && source !== "agent" && source !== "nifty" && source !== "media" ? `Open in ${label}` : "Open link" } : null,
    attachment,
    task: taskId ? { id: taskId, title: text(task.title) } : null,
    activity,
  };
}

type Unnumbered = Omit<EvidenceRecord, "number">;
const timeValue = (record: Unnumbered) => (record.time.kind === "at" ? Date.parse(record.time.iso) : null);
const undatedRank = (record: Unnumbered) => (record.time.kind === "all-day" ? 0 : 1);

/** Timed records follow the clock; daily totals and undated records always come
 * after them, because a guessed position would read as a real time. */
function compareRecords(left: Unnumbered, right: Unnumbered, order: EvidenceOrder) {
  const a = timeValue(left);
  const b = timeValue(right);
  if (a !== null && b !== null) return (order === "newest" ? b - a : a - b) || left.id.localeCompare(right.id);
  if (a !== null) return -1;
  if (b !== null) return 1;
  return undatedRank(left) - undatedRank(right) || left.id.localeCompare(right.id);
}

/** Build one day's records. Duplicate ids collapse to one record. */
export function buildEvidenceRecords(rows: readonly EvidenceRow[] | null | undefined, timezone?: string): EvidenceRecord[] {
  const byId = new Map<string, Unnumbered>();
  for (const row of rows ?? []) {
    const record = row && typeof row === "object" ? recordFromRow(row, timezone) : null;
    if (record && !byId.has(record.id)) byId.set(record.id, record);
  }
  return [...byId.values()]
    .sort((left, right) => compareRecords(left, right, "oldest"))
    .map((record, index) => ({ ...record, number: index + 1 }));
}

function searchText(record: EvidenceRecord) {
  return [record.title, record.summary, record.sourceLabel, record.typeLabel, record.attribution.label, record.repository, record.task?.title, record.attachment?.fileName, ...(record.activity?.apps.map((app) => app.name) ?? [])]
    .filter(Boolean).join(" ").toLowerCase();
}

export function searchEvidence(records: readonly EvidenceRecord[], query: string): EvidenceRecord[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...records];
  return records.filter((record) => {
    const haystack = searchText(record);
    return words.every((word) => haystack.includes(word));
  });
}

export function arrangeEvidence(records: readonly EvidenceRecord[], filter: EvidenceFilter, order: EvidenceOrder): EvidenceRecord[] {
  return records.filter((record) => filter === "all" || record.category === filter).sort((left, right) => compareRecords(left, right, order));
}

export function countEvidence(records: readonly EvidenceRecord[]): Record<EvidenceFilter, number> {
  const counts: Record<EvidenceFilter, number> = { all: records.length, work: 0, recordings: 0, activity: 0 };
  for (const record of records) counts[record.category] += 1;
  return counts;
}

/** Provider rows are filed by UTC day, so a late-evening event can sit on the
 * next day's page. Naming its own date keeps the time truthful. */
export function evidenceTimeLabel(record: Pick<EvidenceRecord, "time">, day: string, timezone?: string): string {
  if (record.time.kind === "all-day") return "All day";
  if (record.time.kind === "unknown") return "No time";
  const time = formatWorkOsTime(record.time.iso, timezone, "No time");
  const localDate = evidenceLocalDate(record.time.iso, timezone);
  return day && localDate !== day && time !== "No time" ? `${formatWorkOsDate(localDate)}, ${time}` : time;
}

export function formatEvidenceMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}
