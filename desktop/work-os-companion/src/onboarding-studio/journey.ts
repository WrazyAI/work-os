/**
 * The simulated first run shared by the onboarding studies.
 *
 * It mirrors the production contract (src/welcome/setup.ts, src/auth.ts): the same
 * fields, the same required answers, the same draft and sign-in states. Nothing
 * here talks to a server, the vault, or the saved onboarding draft. State lives
 * in memory and in this tab's sessionStorage under its own key.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProfileItemKind, WorkProfileItem } from "@wrazy/work-os-shared/onboarding";
import {
  ARCHETYPES, ATTENDANCE_COPY, ORDER, POLICY, SETUP_STEPS, issuesFor, itemsFor, withArchetype, withItem, withItemBack, withToggled, withoutItem,
  type AttendanceState, type AuthFailure, type AuthPhase, type Form, type Issue, type SaveState, type SetupStep, type StepId, type Workspace,
} from "../welcome/setup";
import { drafting, type SuggestRequest } from "../welcome/suggestions";
export * from "../welcome/setup";

export type PersonaId = "new" | "returning" | "missing" | "long" | "flexible";

export interface Scenario {
  persona: PersonaId;
  auth: "approve" | "slow" | AuthFailure;
  save: "ok" | "offline" | "conflict";
  submit: "ok" | "fail";
  /** Suggestions for a role described by hand: asked for live, or made to misbehave. */
  suggest: "live" | "slow" | "fail";
  attendance: AttendanceState;
}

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
  breaks: [],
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

  const change = useCallback((next: (form: Form) => Form) => { setForm(next); touchSave(); }, [touchSave]);
  const chooseArchetype = useCallback((id: string) => { setResumed(false); change((form) => withArchetype(form, id)); }, [change]);
  const toggle = useCallback(<K extends "specialtyIds" | "days">(key: K, value: Form[K][number]) => change((form) => withToggled(form, key, value)), [change]);
  const dropItem = useCallback((item: WorkProfileItem) => change((form) => withoutItem(form, item)), [change]);
  const keepItem = useCallback((item: WorkProfileItem) => change((form) => withItemBack(form, item)), [change]);
  const addItem = useCallback((kind: ProfileItemKind, label: string) => change((form) => withItem(form, kind, label)), [change]);
  const mode = scenario.suggest;
  const suggest = useCallback(<T,>(body: SuggestRequest, signal: AbortSignal) => request<T>(body, mode, signal), [mode]);

  const archetype = ARCHETYPES.find((entry) => entry.id === form.archetypeId) ?? null;
  return {
    concept, step, direction, form, done, scenario, auth, notice, save, problem, submitting, submitError, entering, resumed, run,
    workspace: PERSONAS[scenario.persona].workspace, archetype,
    attendance: ATTENDANCE_COPY[scenario.attendance], onShift: scenario.attendance === "active" || scenario.attendance === "paused", policy: POLICY, suggest,
    // The answers being sent can’t change underneath the request.
    reopen: () => window.dispatchEvent(new Event("studio:reopen-browser")), signInLink: async () => "https://app.wrazyhq.com/work-os/desktop/connect?challenge=sample&state=sample",
    server: { address: "https://app.wrazyhq.com", save: async () => "That address works. This prototype doesn’t connect to it." },
    patch, revise, move: (next: StepId) => { if (!submitting) move(next); }, connect, openBrowser, approve, stopWaiting, confirm, report, back, enter, restart, jump, stageAuth,
    chooseArchetype, toggle, dropItem, keepItem, addItem,
    setScenario: (next: Partial<Scenario>) => setScenario((now) => ({ ...now, ...next })),
    resolveConflict: () => { window.clearTimeout(saveTimer.current); setScenario((now) => ({ ...now, save: "ok" })); setSave("saved"); },
    dismissResumed: () => setResumed(false),
  };
}
export type Journey = ReturnType<typeof useJourney>;

/** Live suggestions through the studio's own server, or a simulated failure. */
async function request<T>(body: SuggestRequest, mode: Scenario["suggest"], signal: AbortSignal): Promise<T> {
  if (mode !== "live") await new Promise((resolve) => setTimeout(resolve, mode === "slow" ? 6000 : 900));
  if (mode === "fail") throw new Error("Simulated: suggestions unavailable");
  const response = await fetch("/__studio/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
  if (!response.ok) throw new Error(`suggestions answered ${response.status}`);
  return await response.json() as T;
}
