/**
 * Setup as the welcome and the onboarding studies draw it: the answers, what
 * makes them complete, and the words for them. No network and no storage here.
 * `Journey` is what a screen is given. The app's comes from the person's own
 * record (useSetupCheck.ts); the studies simulate theirs.
 */
import {
  specialtySelectionIssue,
  workProfileCatalog,
  type ProfileItemKind,
  type WorkArchetype,
  type WorkProfileItem,
} from "@wrazy/work-os-shared/onboarding";
import { validateWorkOsBreakWindows } from "@wrazy/work-os-shared/schedule-validation";
import { untouched, type Offered, type SuggestRequest } from "./suggestions";

export type StepId = "connect" | "you" | "work" | "week" | "privacy" | "ready" | "myday";
export const SETUP_STEPS = ["you", "work", "week", "privacy"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export const ORDER: StepId[] = ["connect", ...SETUP_STEPS, "ready", "myday"];

export type AuthPhase = "idle" | "opening" | "waiting" | "finishing" | "connected" | "failed";
export type AuthFailure = "server" | "browser" | "expired" | "mismatch" | "offline" | "cancelled";

/** `failed` is the app's: a change that reached neither the server nor a queue. */
export type SaveState = "saved" | "saving" | "offline" | "conflict" | "failed";
export type AttendanceState = "active" | "paused" | "off_shift" | "unknown";

export interface Form {
  name: string;
  email: string;
  archetypeId: string;
  customRole: string;
  specialtyIds: string[];
  /** Specialties for a role described by hand, and the answers they and the
   *  daily details were made for. Only Assembly 2.0 fills these. */
  offered: Offered[];
  offeredFor: string;
  draftedFor: string;
  items: WorkProfileItem[];
  removed: WorkProfileItem[];
  arrangement: "scheduled" | "flexible";
  days: number[];
  start: string;
  end: string;
  /** Only where Worktivity doesn't record them (`Workspace.breaks`). */
  breaks: { start: string; end: string }[];
  timezone: string;
  notifications: boolean;
  voice: boolean;
  exclusions: string;
  consent: boolean;
}

export interface Workspace {
  name: string;
  role: string | null;
  teams: string[];
  managers: string[];
  worktivity: boolean;
  /** Breaks are this person's to enter; Worktivity doesn't keep them here. */
  breaks?: boolean;
  suggestedArchetype: string | null;
}

export let ARCHETYPES: WorkArchetype[] = workProfileCatalog().archetypes;
/** The server's list wins over the one this build came with, which may be older. */
export function takeCatalog(list: WorkArchetype[] | undefined) { if (list?.length) ARCHETYPES = list; }
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const KIND_LABEL: Record<ProfileItemKind, string> = {
  responsibility: "What I do",
  deliverable: "What I produce",
  evidence: "Where it shows up",
};

/** Server text, src/lib/work-os-onboarding.ts. Quoted, never paraphrased into a
 *  stronger promise. */
export const POLICY = {
  version: "work-tracking-v1",
  purpose: "Employee work planning, task coordination, evidence collection, and manager-reviewable reporting within Work OS.",
  assurance: "The collected information is limited to Work OS work-tracking purposes and is not authorized for unrelated use.",
  retention: "Encrypted raw screenshots are retained for 30 days, then deleted.",
  limitation: "Screenshots provide sampled activity context only; they do not prove productivity or task completion.",
  sensitive: "Sensitive app/domain captures are excluded before processing or deleted immediately when detected.",
  payroll: "These sampled screenshots and activity recaps may also be used to prepare payroll hours for administrator review.",
  consent: "I accept Work OS tracking and the sampled screenshot-analysis policy above, including encrypted 30-day raw retention, sensitive-capture deletion, and the fact screenshots do not prove productivity or task completion.",
};
/** The policy's six data categories, in the words an employee would use. */
export const COLLECTED = [
  "Your work identity",
  "Your schedule",
  "Tasks and projects",
  "Activity, including sampled Worktivity screenshots",
  "Links to work you produce",
  "Check-ins and reports",
];

export const itemsFor = (id: string) => ARCHETYPES.find((entry) => entry.id === id)?.items ?? [];

export function breaksFit({ breaks, start, end }: Pick<Form, "breaks" | "start" | "end">) {
  try { validateWorkOsBreakWindows(breaks, start, end); return true; } catch { return false; }
}

export interface Issue { field: string; message: string }

/** The same required answers as production, grouped by the shorter sequence.
 *  Details still being suggested are not missing: nobody waits for them. */
export function issuesFor(step: SetupStep, form: Form, coming = false): Issue[] {
  const issues: Issue[] = [];
  if (step === "you" && !form.name.trim()) issues.push({ field: "name", message: "Add the name you want to be called." });
  if (step === "you" && !form.email.trim()) issues.push({ field: "email", message: "Add your work email to finish setup." });
  if (step === "work") {
    const archetype = ARCHETYPES.find((entry) => entry.id === form.archetypeId);
    if (!archetype) issues.push({ field: "archetype", message: "Pick the closest fit to continue." });
    else if (specialtySelectionIssue(archetype, form.specialtyIds)) issues.push({ field: "specialty", message: "Choose at least one specialty." });
    if (form.archetypeId === "custom" && !form.customRole.trim()) issues.push({ field: "customRole", message: "Describe your work in a few words." });
    if (archetype && !form.items.length && !coming) issues.push({ field: "items", message: "Keep at least one, so Otto knows what to listen for." });
  }
  if (step === "week") {
    if (!form.days.length) issues.push({ field: "days", message: "Choose at least one working day." });
    if (form.arrangement === "scheduled" && (!form.start || !form.end)) issues.push({ field: "hours", message: "Add a start and an end time." });
    else if (form.arrangement === "scheduled" && form.start === form.end) issues.push({ field: "hours", message: "Start and finish need to be different times." });
    else if (form.arrangement === "scheduled" && !breaksFit(form)) issues.push({ field: "breaks", message: "Keep each break inside your hours, without overlaps." });
    if (!form.timezone.trim()) issues.push({ field: "timezone", message: "Choose your timezone." });
  }
  if (step === "privacy" && !form.consent) issues.push({ field: "consent", message: "Setup needs your agreement to finish." });
  return issues;
}

export const FAILURE_COPY: Record<AuthFailure, { title: string; body: string; action: string }> = {
  browser: { title: "Your browser didn’t open.", body: "Try again. If it still doesn’t, copy the sign-in link and paste it into any browser on this computer.", action: "Try again" },
  expired: { title: "That approval ran out.", body: "An approval works once and lasts five minutes. Start again to get a new one.", action: "Start again" },
  mismatch: { title: "That sign-in was for an older request.", body: "Close any old Work OS tabs, then start again from here.", action: "Start again" },
  server: { title: "Sign-in didn’t finish.", body: "You may have approved it, but Work OS couldn’t complete it. Start again to get a new approval.", action: "Start again" },
  offline: { title: "You’re offline.", body: "Work OS needs the internet to connect. Reconnect, then try again.", action: "Try again" },
  cancelled: { title: "Connection stopped.", body: "Nothing was connected. Start again whenever you’re ready.", action: "Connect workspace" },
};

export const ATTENDANCE_COPY: Record<AttendanceState, { title: string; body: string }> = {
  active: { title: "You’re online.", body: "Worktivity shows you working now." },
  paused: { title: "You’re on a break.", body: "Worktivity shows a break in progress." },
  off_shift: { title: "Waiting for Worktivity.", body: "Your day starts here when you clock in." },
  unknown: { title: "Attendance isn’t available yet.", body: "Work OS will keep checking Worktivity without guessing your status." },
};

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
export const initials = (name: string) => {
  // The first two names, as the app's own avatar has it.
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
};
export const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h! * 60 + m! : null;
};
export const clock = (value: number) => {
  const wrapped = ((Math.round(value) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
};
/** The same clock style the native time fields use. */
export const clockText = (value: number) => new Date(2000, 0, 1, 0, Math.round(value)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
/** Length of the shift in minutes; a shift may cross midnight. */
export const shiftLength = (form: Pick<Form, "start" | "end">) => {
  const start = minutes(form.start), end = minutes(form.end);
  if (start === null || end === null) return null;
  return end > start ? end - start : end + 1440 - start;
};
export const hoursText = (total: number) => {
  const h = Math.floor(total / 60), m = total % 60;
  return m ? `${h}h ${m}m` : `${h} hours`;
};
/** "Mon to Fri", "Mon, Tue and Thu". Weeks read from Monday. */
export function daysText(days: number[]) {
  const order = [1, 2, 3, 4, 5, 6, 0].filter((day) => days.includes(day));
  const names = order.map((day) => DAY_NAMES[day]!.slice(0, 3));
  if (!names.length) return "";
  if (names.length === 7) return "every day";
  const positions = order.map((day) => (day + 6) % 7);
  if (names.length > 2 && positions.every((pos, i) => i === 0 || pos === positions[i - 1]! + 1)) return `${names[0]} to ${names[names.length - 1]}`;
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export const listText = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);


/** What a screen can read and do. Nothing in it says where the answers live. */
export interface Journey {
  step: StepId;
  form: Form;
  done: SetupStep[];
  workspace: Workspace;
  archetype: WorkArchetype | null;
  attendance: { title: string; body: string };
  /** Clocked in, or on a break. */
  onShift: boolean;
  policy: typeof POLICY;
  /** The answers as they were last known to be saved, when a screen compares. */
  original?: Form;
  auth: { phase: AuthPhase; failure: AuthFailure | null; slow: boolean };
  notice: string | null;
  save: SaveState;
  problem: (Issue & { at: number }) | null;
  submitting: boolean;
  submitError: string | null;
  entering: boolean;
  resumed: boolean;
  patch: (next: Partial<Form>) => void;
  revise: (change: (form: Form) => Form) => void;
  move: (next: StepId) => void;
  confirm: () => boolean;
  enter: () => void;
  connect: () => void;
  stopWaiting: () => void;
  restart: () => void;
  chooseArchetype: (id: string) => void;
  toggle: <K extends "specialtyIds" | "days">(key: K, value: Form[K][number]) => void;
  dropItem: (item: WorkProfileItem) => void;
  keepItem: (item: WorkProfileItem) => void;
  addItem: (kind: ProfileItemKind, label: string) => void;
  resolveConflict: () => void;
  retrySave?: () => void;
  /** Opens the browser again for the request already waiting. */
  reopen: () => void;
  /** The address of that request, for a browser that didn't open. */
  signInLink: () => Promise<string>;
  /** Where the workspace lives. Rejects with the reason when it can't be used. */
  server: { address: string; save: (address: string) => Promise<string> };
  /** They have used Work OS on this computer, so this is a way back in. */
  known?: boolean;
  /** False while My Day is still loading behind the scene. */
  dayReady?: boolean;
  /** The work email the workspace has isn't the one on file, so they can type it. */
  askEmail?: boolean;
  /** Said where a saved answer would be: nothing here leaves this computer. */
  simulated?: boolean;
  /** Asks for help with a role described by hand. Without it, none is offered. */
  suggest?: <T>(body: SuggestRequest, signal: AbortSignal) => Promise<T>;
}

/** Another kind of work brings its own list, and keeps what the person added. */
export function withArchetype(form: Form, id: string): Form {
  if (form.archetypeId === id) return form;
  const suggested = new Set(ARCHETYPES.flatMap((entry) => entry.items.map((item) => item.id)));
  const kept = form.items.filter((item) => item.source !== "suggested" || (!suggested.has(item.id) && !untouched(item)));
  return { ...form, archetypeId: id, specialtyIds: [], offered: [], offeredFor: "", draftedFor: "", removed: [], items: [...kept, ...itemsFor(id)] };
}
export function withToggled<K extends "specialtyIds" | "days">(form: Form, key: K, value: Form[K][number]): Form {
  const list = form[key] as (string | number)[];
  const next = list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
  return { ...form, [key]: key === "days" ? (next as number[]).sort((a, b) => a - b) : next };
}
export const withoutItem = (form: Form, item: WorkProfileItem): Form => ({ ...form, items: form.items.filter((entry) => entry.id !== item.id), removed: [...form.removed, item] });
/** Putting a suggestion back is choosing it, so later ones leave it alone. */
export const withItemBack = (form: Form, item: WorkProfileItem): Form => ({ ...form, removed: form.removed.filter((entry) => entry.id !== item.id), items: [...form.items, untouched(item) ? { ...item, source: "user" } : item] });
export function withItem(form: Form, kind: ProfileItemKind, label: string): Form {
  const text = label.trim().slice(0, 120);
  if (!text || form.items.some((item) => item.kind === kind && item.label.toLowerCase() === text.toLowerCase())) return form;
  return { ...form, items: [...form.items, { id: `user:${kind}:${text.toLowerCase()}`, kind, label: text, source: "user" }] };
}
