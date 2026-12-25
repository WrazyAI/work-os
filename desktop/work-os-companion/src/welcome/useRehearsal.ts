import { useEffect, useMemo, useRef, useState } from "react";
import { applyOnboardingScenario } from "../scenarios";
import type { DebugScenario, OnboardingData } from "../types";
import type { Details, SuggestRequest } from "@wrazy/work-os-shared/role-suggestions";
import type { AuthFailure, Journey } from "./setup";
import type { SetupPatch, SetupStore } from "./useSetupCheck";
import type { DeskStore } from "./desk/setup";
import { simulatedStore } from "./desk/store";

/**
 * Signing in and setting up, as a debugger scenario plays them. The scenes get
 * this in place of the app's own actions, so a scenario can go all the way
 * through without a browser opening, a request being made or anything being
 * stored. What happens is kept here until the scenario restarts.
 *
 * A trouble happens once, so trying again shows the way out of it. Two last
 * until something is done: being offline, and a browser that never answers.
 */
export interface Rehearsal {
  /** Goes up each time the scenario starts over. Zero is the real thing. */
  take: number;
  /** The scenario after what has been done in it: signed in, or finished. */
  scenario: DebugScenario;
  data: OnboardingData | null;
  auth: { opening: boolean; awaiting: boolean; failure: AuthFailure | null };
  connect: () => void;
  reopen: () => void;
  stop: () => void;
  signOut: () => void;
  saveDraft: (body: Record<string, unknown>) => Promise<OnboardingData | { queued: true }>;
  reload: () => Promise<OnboardingData>;
  submit: (body: Record<string, unknown>) => Promise<void>;
  suggest: Journey["suggest"];
  store: SetupStore;
  /** A sample workspace for an administrator to set up. */
  desk: DeskStore;
}

const OPENING = 600, APPROVING = 2400, SAVING = 350, SENDING = 900, THINKING = 900, THINKING_SLOWLY = 6000;
const IDLE: Rehearsal["auth"] = { opening: false, awaiting: false, failure: null };
const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((done, stop) => {
  const id = setTimeout(done, ms);
  signal?.addEventListener("abort", () => { clearTimeout(id); stop(new DOMException("Aborted", "AbortError")); }, { once: true });
});
const failed = (message: string, status: number | null) => Object.assign(new Error(message), { status });

/** What starts it over. Troubles don't: they can be changed while it plays. */
const startsWith = (s: DebugScenario) => (s.enabled ? JSON.stringify([s.run, s.authState, s.onboardingState, s.invalidateOnboardingData, s.missingDetails, s.setupLeftAt, s.welcome]) : "");

/** A record with these answers in it, as the server would answer. */
export function withAnswers(data: OnboardingData, answers: SetupPatch & { preferredName?: string; step?: string }): OnboardingData {
  const { profile, draft } = data, name = answers.displayName ?? answers.preferredName;
  return {
    ...data,
    profile: {
      ...profile,
      ...(name && { displayName: name }),
      ...(answers.timezone && { timezone: answers.timezone }),
      ...(answers.schedule && { schedule: answers.schedule }),
      ...(answers.notifications && { notifications: answers.notifications }),
      privacy: { ...profile.privacy, ...answers.privacy },
      workPreferences: { ...profile.workPreferences, ...answers.workPreferences },
    },
    draft: { ...draft, step: answers.step ?? draft.step, updatedAt: new Date().toISOString(), revision: draft.revision + 1 },
  };
}

export function finishedSetup(data: OnboardingData): OnboardingData {
  const all = Object.fromEntries(Object.keys(data.employeeRequirements).map((key) => [key, true])) as OnboardingData["employeeRequirements"];
  return { ...data, employeeRequirements: all, employeeComplete: true, onboardingRequired: false, status: "complete", submittedAt: new Date().toISOString() };
}

/** Plainly samples: they fit any role, and nobody was asked. */
const SAMPLES: { specialties: string[]; details: Details } = {
  specialties: ["Planning", "Coordination", "Client work", "Quality checks", "Documentation", "Training"],
  details: {
    responsibility: ["Plan the week’s work", "Coordinate with the team", "Check finished work", "Answer questions"],
    deliverable: ["Work plans", "Progress notes", "Finished checklists", "Handover documents"],
    evidence: ["Project boards", "Shared documents", "Calendars"],
  },
};

export function useRehearsal(scenario: DebugScenario, onboarding: OnboardingData | null): Rehearsal {
  const start = startsWith(scenario);
  const [play, setPlay] = useState(() => ({ start, take: start ? 1 : 0, last: 1 }));
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [record, setRecord] = useState<OnboardingData | null>(null);
  const [auth, setAuth] = useState(IDLE);
  // Started over while rendering, so no frame shows the last one's answers.
  if (play.start !== start) {
    setPlay({ start, take: start ? play.last + 1 : 0, last: play.last + 1 });
    setSignedIn(null); setRecord(null); setAuth(IDLE);
  }
  const { take } = play;

  const base = useMemo(() => applyOnboardingScenario(onboarding, scenario), [onboarding, scenario]);
  const kept = record ?? base, on = scenario.enabled;
  const data = useMemo(() => (on && kept?.catalog ? { ...kept, catalog: { ...kept.catalog, customSpecialties: scenario.suggestions !== "none" } } : kept), [kept, on, scenario.suggestions]);
  const finished = record !== null && !record.onboardingRequired;
  const now = useMemo<DebugScenario>(() => (!on ? scenario : {
    ...scenario,
    ...(signedIn !== null && { authState: signedIn ? "real" : "unauthenticated" }),
    ...(finished && { onboardingState: "complete", invalidateOnboardingData: false, missingDetails: [] }),
  }), [finished, on, scenario, signedIn]);

  const latest = useRef({ scenario, data, take }); latest.current = { scenario, data, take };
  const spent = useRef({ take: 0, on: new Set<string>() }), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), [take]);

  const desk = useMemo(() => simulatedStore(() => latest.current.scenario.setupTrouble), [take]); // eslint-disable-line react-hooks/exhaustive-deps
  const actions = useMemo(() => {
    /** True the first time this trouble is met in this take. */
    const once = (trouble: string) => {
      const { take } = latest.current;
      if (spent.current.take !== take) spent.current = { take, on: new Set() };
      if (spent.current.on.has(trouble)) return false;
      spent.current.on.add(trouble);
      return true;
    };
    /** What was asked before a restart never answers: whoever asked has gone. */
    const during = async (ms: number) => { const { take } = latest.current; await wait(ms); if (latest.current.take !== take) await new Promise<never>(() => undefined); return take; };
    const later = (ms: number, then: () => void) => { clearTimeout(timer.current); timer.current = setTimeout(then, ms); };
    const keep = (next: OnboardingData, take: number) => { if (latest.current.take === take) { latest.current.data = next; setRecord(next); } return next; };
    const arrive = () => { setAuth(IDLE); setSignedIn(true); };
    const stopAt = (failure: AuthFailure) => setAuth({ opening: false, awaiting: false, failure });

    const connect = (again = false) => {
      setAuth({ opening: true, awaiting: false, failure: null });
      later(OPENING, () => {
        const { signIn } = latest.current.scenario;
        if ((signIn === "browser" || signIn === "offline") && once(signIn)) return stopAt(signIn);
        setAuth({ opening: false, awaiting: true, failure: null });
        if (signIn === "no_answer" && !again) return;
        later(APPROVING, () => (signIn === "expired" || signIn === "mismatch" || signIn === "server") && once(signIn) ? stopAt(signIn) : arrive());
      });
    };

    const write = async (answers: Parameters<typeof withAnswers>[1]): Promise<OnboardingData | { queued: true }> => {
      const take = await during(SAVING);
      const { data, scenario: { setupTrouble: trouble } } = latest.current;
      if (!data) throw failed("There is no setup in this scenario.", 404);
      if (trouble === "offline") return { queued: true };
      if (trouble === "save_fails" && once(trouble)) throw failed("Scenario: the answer wasn’t saved.", 500);
      if (trouble === "conflict" && once(trouble)) {
        // What the other device saved, for them to load.
        const { schedule } = data.profile;
        keep(withAnswers(data, { schedule: { ...schedule, daysOfWeek: [1, 2, 3, 4], shiftStart: "10:00", shiftEnd: "18:00" } }), take);
        throw failed("Scenario: newer answers were saved on another device.", 409);
      }
      return keep(withAnswers(data, answers), take);
    };
    const reload = async () => {
      await during(SAVING);
      if (!latest.current.data) throw failed("There is no setup in this scenario.", 404);
      return latest.current.data;
    };

    return {
      connect: () => connect(), reopen: () => connect(true),
      stop: () => { clearTimeout(timer.current); setAuth(IDLE); },
      signOut: () => { clearTimeout(timer.current); setAuth(IDLE); setSignedIn(false); },
      saveDraft: write, reload,
      submit: async (body: Record<string, unknown>) => {
        const take = await during(SENDING);
        const { data, scenario: { setupTrouble: trouble } } = latest.current;
        if (!data) throw failed("There is no setup in this scenario.", 404);
        if (trouble === "offline") throw failed("Scenario: this device is offline.", null);
        if (trouble === "submit_fails" && once(trouble)) throw failed("Scenario: setup couldn’t be finished.", 500);
        if (trouble === "wrong_email" && once(trouble)) throw failed("Use your mapped work email.", 400);
        keep(finishedSetup(withAnswers(data, body)), take);
        if (trouble === "lost_reply" && once(trouble)) throw failed("Scenario: the reply was lost.", null);
      },
      store: {
        save: async (patch: SetupPatch) => {
          const saved = await write(patch);
          if ("queued" in saved) throw failed("Scenario: this device is offline.", null);
          return saved;
        },
        reload,
      } satisfies SetupStore,
      suggest: async <T,>(ask: SuggestRequest, signal: AbortSignal): Promise<T> => {
        const { suggestions } = latest.current.scenario;
        await wait(suggestions === "slow" ? THINKING_SLOWLY : THINKING, signal);
        if (suggestions === "down") throw failed("Scenario: suggestions are unavailable.", 503);
        return (ask.want === "specialties" ? { specialties: SAMPLES.specialties } : SAMPLES.details) as T;
      },
    };
  }, []);

  return { ...actions, desk, take, scenario: now, data, auth, suggest: on && scenario.suggestions === "none" ? undefined : actions.suggest };
}
