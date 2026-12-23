/**
 * The simulated first run shared by the three onboarding studies.
 *
 * It mirrors the production contract (src/Onboarding.tsx, src/auth.ts): the same
 * fields, the same required answers, the same draft and sign-in states. Nothing
 * here talks to a server, the vault, or the saved onboarding draft. State lives
 * in memory and in this tab's sessionStorage under its own key.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  specialtySelectionIssue,
  workProfileCatalog,
  type ProfileItemKind,
  type WorkArchetype,
  type WorkProfileItem,
} from "@wrazy/work-os-shared/onboarding";

export type StepId = "connect" | "you" | "work" | "week" | "privacy" | "ready" | "myday";
export const SETUP_STEPS = ["you", "work", "week", "privacy"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
const ORDER: StepId[] = ["connect", ...SETUP_STEPS, "ready", "myday"];

export type AuthPhase = "idle" | "opening" | "waiting" | "finishing" | "connected" | "failed";
export type AuthFailure = "browser" | "expired" | "mismatch" | "offline" | "cancelled";
import { drafting, untouched, type Offered } from "./suggestions";

export type SaveState = "saved" | "saving" | "offline" | "conflict";
export type AttendanceState = "active" | "paused" | "off_shift" | "unknown";
export type PersonaId = "new" | "returning" | "missing" | "long" | "flexible";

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
  suggestedArchetype: string | null;
}

export interface Scenario {
  persona: PersonaId;
  auth: "approve" | "slow" | AuthFailure;
  save: "ok" | "offline" | "conflict";
  submit: "ok" | "fail";
  /** Suggestions for a role described by hand: asked for live, or made to misbehave. */
  suggest: "live" | "slow" | "fail";
  attendance: AttendanceState;
}

const CATALOG = workProfileCatalog().archetypes;
export const ARCHETYPES: WorkArchetype[] = CATALOG;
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

const itemsFor = (id: string) => CATALOG.find((entry) => entry.id === id)?.items ?? [];

const BASE_FORM: Form = {
  name: "Jamie Mensah",
  email: "jamie@wrazy.com",
  archetypeId: "engineering",
  customRole: "",
  specialtyIds: ["engineering:frontend"],
  offered: [],
  offeredFor: "",
  draftedFor: "",
  items: itemsFor("engineering"),
  removed: [],
  arrangement: "scheduled",
  days: [1, 2, 3, 4, 5],
  start: "09:00",
  end: "17:00",
  timezone: "Africa/Accra",
  notifications: true,
  voice: false,
  exclusions: "",
  consent: false,
};
const BASE_WORKSPACE: Workspace = {
  name: "Wrazy",
  role: "Developer",
  teams: ["Product Engineering"],
  managers: ["Alex Morgan"],
  worktivity: true,
  suggestedArchetype: "engineering",
};

export const PERSONAS: Record<PersonaId, { label: string; form: Form; workspace: Workspace; resumeAt?: SetupStep }> = {
  new: { label: "New employee", form: BASE_FORM, workspace: BASE_WORKSPACE },
  returning: {
    label: "Returning, half finished",
    form: { ...BASE_FORM, name: "Jamie", specialtyIds: ["engineering:frontend", "engineering:platform"], voice: true, exclusions: "1password.com" },
    workspace: BASE_WORKSPACE,
    resumeAt: "week",
  },
  missing: {
    label: "Missing details",
    form: { ...BASE_FORM, name: "", archetypeId: "", specialtyIds: [], items: [], days: [], timezone: "" },
    workspace: { ...BASE_WORKSPACE, role: null, teams: [], managers: [], worktivity: false, suggestedArchetype: null },
  },
  long: {
    label: "Long names",
    form: {
      ...BASE_FORM,
      name: "Maximiliana Oluwaseun Featherstonehaugh",
      email: "maximiliana.oluwaseun-featherstonehaugh@international-operations.wrazy.com",
      archetypeId: "support",
      specialtyIds: ["support:technical-support", "support:customer-success", "support:escalations"],
      items: itemsFor("support"),
      timezone: "America/Argentina/Buenos_Aires",
    },
    workspace: {
      name: "Wrazy International Customer Operations and Partnerships",
      role: "Senior Customer Success and Technical Escalations Lead",
      teams: ["Customer Support & Success, Latin America", "Partner Enablement"],
      managers: ["Alexandria Montgomery-Whitfield", "Bartholomew Adeyemi"],
      worktivity: true,
      suggestedArchetype: "support",
    },
  },
  flexible: {
    label: "Contractor, flexible hours",
    form: { ...BASE_FORM, name: "Ines Duarte", email: "ines@wrazy.com", archetypeId: "design", specialtyIds: ["design:product-design"], items: itemsFor("design"), arrangement: "flexible", days: [1, 2, 4], start: "", end: "", timezone: "Europe/Lisbon" },
    workspace: { ...BASE_WORKSPACE, role: "Product designer, contract", teams: ["Design"], suggestedArchetype: "design" },
  },
};

export interface Issue { field: string; message: string }

/** The same required answers as production, grouped by the shorter sequence.
 *  Details still being suggested are not missing: nobody waits for them. */
export function issuesFor(step: SetupStep, form: Form, coming = false): Issue[] {
  const issues: Issue[] = [];
  if (step === "you" && !form.name.trim()) issues.push({ field: "name", message: "Add the name you want to be called." });
  if (step === "work") {
    const archetype = CATALOG.find((entry) => entry.id === form.archetypeId);
    if (!archetype) issues.push({ field: "archetype", message: "Pick the closest fit to continue." });
    else if (specialtySelectionIssue(archetype, form.specialtyIds)) issues.push({ field: "specialty", message: "Choose at least one specialty." });
    if (form.archetypeId === "custom" && !form.customRole.trim()) issues.push({ field: "customRole", message: "Describe your work in a few words." });
    if (archetype && !form.items.length && !coming) issues.push({ field: "items", message: "Keep at least one, so Otto knows what to listen for." });
  }
  if (step === "week") {
    if (!form.days.length) issues.push({ field: "days", message: "Choose at least one working day." });
    if (form.arrangement === "scheduled" && (!form.start || !form.end)) issues.push({ field: "hours", message: "Add a start and an end time." });
    if (!form.timezone.trim()) issues.push({ field: "timezone", message: "Choose your timezone." });
  }
  if (step === "privacy" && !form.consent) issues.push({ field: "consent", message: "Setup needs your agreement to finish." });
  return issues;
}

export const FAILURE_COPY: Record<AuthFailure, { title: string; body: string; action: string }> = {
  browser: { title: "Your browser didn’t open.", body: "Try again. If it still doesn’t, copy the sign-in link and paste it into any browser on this computer.", action: "Try again" },
  expired: { title: "That approval ran out.", body: "An approval works once and lasts five minutes. Start again to get a new one.", action: "Start again" },
  mismatch: { title: "That sign-in was for an older request.", body: "Close any old Work OS tabs, then start again from here.", action: "Start again" },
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

interface Snapshot { step: StepId; form: Form; done: SetupStep[]; scenario: Scenario }

const query = () => new URLSearchParams(typeof location === "undefined" ? "" : location.search);
const DEFAULT_SCENARIO: Scenario = { persona: "new", auth: "approve", save: "ok", submit: "ok", suggest: "live", attendance: "off_shift" };
const oneOf = <T extends string>(value: string | null, allowed: readonly T[], fallback: T) => (allowed.includes(value as T) ? (value as T) : fallback);

function scenarioFromQuery(params: URLSearchParams): Scenario {
  return {
    persona: oneOf(params.get("persona"), Object.keys(PERSONAS) as PersonaId[], DEFAULT_SCENARIO.persona),
    auth: oneOf(params.get("auth"), ["approve", "slow", "browser", "expired", "mismatch", "offline", "cancelled"] as const, "approve"),
    save: oneOf(params.get("save"), ["ok", "offline", "conflict"] as const, "ok"),
    submit: oneOf(params.get("submit"), ["ok", "fail"] as const, "ok"),
    suggest: oneOf(params.get("suggest"), ["live", "slow", "fail"] as const, "live"),
    attendance: oneOf(params.get("attendance"), ["active", "paused", "off_shift", "unknown"] as const, "off_shift"),
  };
}

const doneBefore = (step: StepId): SetupStep[] => SETUP_STEPS.filter((entry) => ORDER.indexOf(entry) < ORDER.indexOf(step));

/** Both reveals, the employee's and the administrator's: setup is behind them. */
const settled = (concept: string) => concept === "reveal" || concept === "desk";

function openingState(concept: string): Snapshot & { resumed: boolean } {
  const params = query();
  const scenario = scenarioFromQuery(params);
  const persona = PERSONAS[scenario.persona];
  const asked = params.get("step") as StepId | null;
  // The reveal is for people whose setup is finished, and it plays from the top.
  if (settled(concept)) return { step: asked && ORDER.includes(asked) ? asked : "connect", form: { ...persona.form, consent: true }, done: [...SETUP_STEPS], scenario, resumed: false };
  if (asked && ORDER.includes(asked)) {
    const form = ORDER.indexOf(asked) > ORDER.indexOf("privacy") ? { ...persona.form, consent: true } : persona.form;
    return { step: asked, form, done: doneBefore(asked), scenario, resumed: false };
  }
  // A link that names a person or a sign-in starts clean; any other resumes,
  // with whatever else the link asks for on top.
  if (!params.has("persona") && !params.has("auth")) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`onboarding-studio:${concept}`) ?? "null") as Snapshot | null;
      if (saved && ORDER.includes(saved.step) && saved.step !== "connect") {
        const asks = Object.fromEntries((["save", "submit", "suggest", "attendance"] as const).filter((key) => params.has(key)).map((key) => [key, scenario[key]]));
        return { ...saved, form: { ...BASE_FORM, ...saved.form }, scenario: { ...DEFAULT_SCENARIO, ...saved.scenario, ...asks }, step: saved.step === "myday" ? "ready" : saved.step, resumed: saved.step !== "ready" && saved.step !== "myday" };
      }
    } catch { /* a blocked store just starts fresh */ }
  }
  return { step: "connect", form: persona.form, done: [], scenario, resumed: false };
}

export function useJourney(concept: string) {
  const opening = useMemo(() => openingState(concept), [concept]);
  const [step, setStep] = useState<StepId>(opening.step);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [form, setForm] = useState<Form>(opening.form);
  const [done, setDone] = useState<SetupStep[]>(opening.done);
  const [scenario, setScenario] = useState<Scenario>(opening.scenario);
  const [resumed, setResumed] = useState(opening.resumed);
  const [auth, setAuth] = useState<{ phase: AuthPhase; failure: AuthFailure | null; slow: boolean }>(() => {
    const at = query().get("at");
    if (at === "waiting" || at === "slow") return { phase: "waiting", failure: null, slow: at === "slow" };
    if (at === "failed") return { phase: "failed", failure: oneOf(query().get("auth"), ["browser", "expired", "mismatch", "offline", "cancelled"] as const, "expired"), slow: false };
    return { phase: at === "connected" ? "connected" : "idle", failure: null, slow: false };
  });
  const [notice] = useState(() => (query().get("notice") === "expired" ? "This device’s connection expired, so I signed it out. Connect it again to keep working. Nothing you filed is lost." : null));
  const [save, setSave] = useState<SaveState>("saved");
  const [problem, setProblem] = useState<(Issue & { at: number }) | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  /** Counts replays, so the reveal starts over with a clean table. */
  const [run, setRun] = useState(0);
  const failedOnce = useRef(false);
  const reveal = settled(concept), coming = (concept === "assembly2" || reveal) && drafting(form);

  const timers = useRef(new Set<number>());
  const later = useCallback((ms: number, run: () => void) => {
    const id = window.setTimeout(() => { timers.current.delete(id); run(); }, ms);
    timers.current.add(id);
    return id;
  }, []);
  const clearTimers = useCallback(() => { timers.current.forEach((id) => clearTimeout(id)); timers.current.clear(); }, []);
  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    try { sessionStorage.setItem(`onboarding-studio:${concept}`, JSON.stringify({ step, form, done, scenario } satisfies Snapshot)); } catch { /* optional */ }
  }, [concept, step, form, done, scenario]);

  // An answer clears the mark it was carrying, and only that one.
  useEffect(() => {
    if (problem && !SETUP_STEPS.some((entry) => issuesFor(entry, form, coming).some((issue) => issue.field === problem.field))) setProblem(null);
  }, [coming, form, problem]);

  const saveTimer = useRef(0);
  const saveOutcome = useRef(scenario.save);
  saveOutcome.current = scenario.save;
  const touchSave = useCallback((wait = 600) => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      setSave("saving");
      saveTimer.current = window.setTimeout(() => setSave(saveOutcome.current === "ok" ? "saved" : saveOutcome.current), 420);
    }, wait);
  }, []);
  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const patch = useCallback((next: Partial<Form>) => {
    setForm((current) => ({ ...current, ...next }));
    setResumed(false);
    touchSave();
  }, [touchSave]);

  /** A change worked out from the latest answers, for ones that arrive late. */
  const revise = useCallback((change: (form: Form) => Form) => { setForm(change); touchSave(); }, [touchSave]);

  const move = useCallback((next: StepId) => {
    setStep((current) => { setDirection(ORDER.indexOf(next) >= ORDER.indexOf(current) ? "forward" : "back"); return next; });
    setProblem(null);
    setSubmitError(null);
  }, []);

  /* Sign-in. Every phase below is a real companion state; only the browser and
   * the clock are simulated. */
  const openBrowser = useCallback(() => {
    clearTimers();
    setAuth({ phase: "opening", failure: null, slow: false });
    later(700, () => {
      if (scenario.auth === "browser" || scenario.auth === "offline") return setAuth({ phase: "failed", failure: scenario.auth, slow: false });
      setAuth({ phase: "waiting", failure: null, slow: false });
      later(scenario.auth === "slow" ? 2500 : 20_000, () => setAuth((now) => (now.phase === "waiting" ? { ...now, slow: true } : now)));
    });
  }, [clearTimers, later, scenario.auth]);
  const approve = useCallback(() => {
    clearTimers();
    setAuth({ phase: "finishing", failure: null, slow: false });
    later(900, () => {
      if (scenario.auth === "expired" || scenario.auth === "mismatch") {
        setAuth({ phase: "failed", failure: scenario.auth, slow: false });
        // The scenario fails once, so the retry path can be walked to the end.
        setScenario((now) => ({ ...now, auth: "approve" }));
        return;
      }
      setAuth({ phase: "connected", failure: null, slow: false });
      later(1500, () => { setAuth({ phase: "idle", failure: null, slow: false }); move(PERSONAS[scenario.persona].resumeAt ?? "you"); if (PERSONAS[scenario.persona].resumeAt) { setDone(doneBefore(PERSONAS[scenario.persona].resumeAt!)); setResumed(true); } });
    });
  }, [clearTimers, later, move, scenario.auth, scenario.persona]);
  const stopWaiting = useCallback(() => { clearTimers(); setAuth({ phase: "failed", failure: "cancelled", slow: false }); }, [clearTimers]);
  const connect = useCallback(() => {
    if (auth.phase === "failed" && (auth.failure === "browser" || auth.failure === "offline")) setScenario((now) => ({ ...now, auth: "approve" }));
    if (auth.phase === "failed" && (auth.failure === "browser" || auth.failure === "offline")) {
      clearTimers();
      setAuth({ phase: "opening", failure: null, slow: false });
      later(700, () => setAuth({ phase: "waiting", failure: null, slow: false }));
      return;
    }
    openBrowser();
  }, [auth, clearTimers, later, openBrowser]);

  const report = useCallback((at: SetupStep) => {
    const issue = issuesFor(at, form, coming)[0];
    if (issue) setProblem({ ...issue, at: Date.now() });
    return issue ?? null;
  }, [coming, form]);

  const submit = useCallback(() => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    later(1500, () => {
      setSubmitting(false);
      if (scenario.submit === "fail" && !failedOnce.current) {
        failedOnce.current = true;
        setSubmitError("Work OS couldn’t save your setup. Your answers are still here. Try again.");
        return;
      }
      setDone([...SETUP_STEPS]);
      move("ready");
    });
  }, [later, move, scenario.submit, submitting]);

  /** Confirms the step on screen. Returns false when something is missing. */
  const confirm = useCallback(() => {
    if (!SETUP_STEPS.includes(step as SetupStep)) return false;
    const at = step as SetupStep;
    if (report(at)) return false;
    if (save === "conflict") return false;
    // Nothing is submitted again: one part changes, and the rest stay as they were.
    if (reveal) { touchSave(0); move("ready"); return true; }
    const nextDone = SETUP_STEPS.filter((entry) => entry === at || done.includes(entry));
    if (at === "privacy" || nextDone.length === SETUP_STEPS.length) {
      // Any page can be the last one confirmed, so check them all before sending.
      const open = SETUP_STEPS.find((entry) => (entry !== at && !done.includes(entry)) || issuesFor(entry, form, coming).length);
      if (open) { setDone(nextDone.filter((entry) => entry !== open)); move(open); return true; }
      submit();
      return true;
    }
    setDone(nextDone);
    touchSave(0);
    const order = [...SETUP_STEPS];
    const after = [...order.slice(order.indexOf(at) + 1), ...order];
    move(after.find((entry) => !nextDone.includes(entry)) ?? "privacy");
    return true;
  }, [coming, done, form, move, report, reveal, save, step, submit, touchSave]);

  const back = useCallback(() => {
    const index = SETUP_STEPS.indexOf(step as SetupStep);
    if (index > 0) move(SETUP_STEPS[index - 1]!);
  }, [move, step]);

  const enter = useCallback(() => {
    if (entering) return;
    setEntering(true);
    later(1300, () => { setEntering(false); move("myday"); });
  }, [entering, later, move]);

  const restart = useCallback((next?: Partial<Scenario>) => {
    clearTimers();
    window.clearTimeout(saveTimer.current);
    const merged = { ...scenario, ...next };
    failedOnce.current = false;
    setScenario(merged);
    setForm({ ...PERSONAS[merged.persona].form, ...(reveal && { consent: true }) });
    setDone(reveal ? [...SETUP_STEPS] : []);
    setAuth({ phase: "idle", failure: null, slow: false });
    setSave("saved"); setProblem(null); setSubmitting(false); setSubmitError(null); setEntering(false); setResumed(false);
    setDirection("back");
    setStep("connect");
    if (reveal) setRun((now) => now + 1);
  }, [clearTimers, reveal, scenario]);

  /** Prototype controls only: put any screen on stage. */
  const jump = useCallback((to: StepId) => {
    if (reveal && to === "connect") return restart();
    clearTimers();
    setAuth({ phase: "idle", failure: null, slow: false });
    setSubmitting(false); setEntering(false);
    if (!reveal) setDone(doneBefore(to));
    if (to === "ready" || to === "myday") setForm((now) => ({ ...now, consent: true }));
    move(to);
  }, [clearTimers, move, restart, reveal]);
  const stageAuth = useCallback((phase: AuthPhase, failure: AuthFailure | null = null, slow = false) => {
    clearTimers();
    setStep("connect");
    setAuth({ phase, failure, slow });
  }, [clearTimers]);

  const chooseArchetype = useCallback((id: string) => {
    setForm((current) => {
      if (current.archetypeId === id) return current;
      const suggested = new Set(CATALOG.flatMap((entry) => entry.items.map((item) => item.id)));
      const kept = current.items.filter((item) => item.source !== "suggested" || (!suggested.has(item.id) && !untouched(item)));
      return { ...current, archetypeId: id, specialtyIds: [], offered: [], offeredFor: "", draftedFor: "", removed: [], items: [...kept, ...itemsFor(id)] };
    });
    setResumed(false);
    touchSave();
  }, [touchSave]);
  const toggle = useCallback(<K extends "specialtyIds" | "days">(key: K, value: Form[K][number]) => {
    setForm((current) => {
      const list = current[key] as (string | number)[];
      const next = list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
      return { ...current, [key]: key === "days" ? (next as number[]).sort((a, b) => a - b) : next };
    });
    touchSave();
  }, [touchSave]);
  const dropItem = useCallback((item: WorkProfileItem) => {
    setForm((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id), removed: [...current.removed, item] }));
    touchSave();
  }, [touchSave]);
  const keepItem = useCallback((item: WorkProfileItem) => {
    setForm((current) => ({ ...current, removed: current.removed.filter((entry) => entry.id !== item.id), // Putting a suggestion back is choosing it, so later ones leave it alone.
      items: [...current.items, untouched(item) ? { ...item, source: "user" } : item] }));
    touchSave();
  }, [touchSave]);
  const addItem = useCallback((kind: ProfileItemKind, label: string) => {
    const text = label.trim().slice(0, 120);
    if (!text) return;
    setForm((current) => current.items.some((item) => item.kind === kind && item.label.toLowerCase() === text.toLowerCase())
      ? current
      : { ...current, items: [...current.items, { id: `user:${kind}:${text.toLowerCase()}`, kind, label: text, source: "user" }] });
    touchSave();
  }, [touchSave]);

  const archetype = ARCHETYPES.find((entry) => entry.id === form.archetypeId) ?? null;
  return {
    concept, step, direction, form, done, scenario, auth, notice, save, problem, submitting, submitError, entering, resumed, run,
    workspace: PERSONAS[scenario.persona].workspace, archetype,
    attendance: ATTENDANCE_COPY[scenario.attendance],
    // The answers being sent can’t change underneath the request.
    patch, revise, move: (next: StepId) => { if (!submitting) move(next); }, connect, openBrowser, approve, stopWaiting, confirm, report, back, enter, restart, jump, stageAuth,
    chooseArchetype, toggle, dropItem, keepItem, addItem,
    setScenario: (next: Partial<Scenario>) => setScenario((now) => ({ ...now, ...next })),
    resolveConflict: () => { window.clearTimeout(saveTimer.current); setScenario((now) => ({ ...now, save: "ok" })); setSave("saved"); },
    dismissResumed: () => setResumed(false),
  };
}
export type Journey = ReturnType<typeof useJourney>;
