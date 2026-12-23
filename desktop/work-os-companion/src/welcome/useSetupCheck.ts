import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WorkProfileItem, ProfileItemKind } from "@wrazy/work-os-shared/onboarding";
import type { OnboardingData } from "../types";
import {
  ARCHETYPES, ATTENDANCE_COPY, POLICY, SETUP_STEPS, issuesFor, withArchetype, withItem, withItemBack, withToggled, withoutItem,
  type AttendanceState, type Form, type Issue, type Journey, type SaveState, type SetupStep, type StepId,
} from "./setup";
import { draftFromAnswers } from "./suggestions";

/** What `/api/work-os/me/profile` takes. Only what changed is sent. */
export interface SetupPatch {
  displayName?: string;
  timezone?: string;
  schedule?: OnboardingData["profile"]["schedule"];
  notifications?: { desktopEnabled: boolean };
  privacy?: { sensitiveAppExclusions: string[] };
  workPreferences?: { archetypeId?: string; customRoleTitle?: string; specialtyIds?: string[]; items?: WorkProfileItem[]; voiceUpdatesEnabled?: boolean };
  revision?: number;
  clientMutationKey?: string;
}
export interface SetupStore {
  /** Saves one part and answers with the whole record. */
  save: (patch: SetupPatch) => Promise<OnboardingData>;
  reload: () => Promise<OnboardingData>;
}

const NONE = { offered: [], offeredFor: "", draftedFor: "", removed: [] };
export function formFrom({ profile }: OnboardingData): Form {
  const { schedule, workPreferences: work } = profile, flexible = schedule.arrangement === "flexible";
  return {
    ...NONE, name: profile.displayName, email: profile.email,
    archetypeId: work.archetypeId ?? "", customRole: work.customRoleTitle, specialtyIds: work.specialtyIds, items: work.items,
    arrangement: flexible ? "flexible" : "scheduled", days: [...schedule.daysOfWeek].sort((a, b) => a - b), start: (!flexible && schedule.shiftStart?.slice(0, 5)) || "", end: (!flexible && schedule.shiftEnd?.slice(0, 5)) || "",
    timezone: profile.timezone, notifications: profile.notifications.desktopEnabled, voice: work.voiceUpdatesEnabled,
    exclusions: profile.privacy.sensitiveAppExclusions.join(", "), consent: true,
  };
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The smallest change that makes the record say what the page says, or null. */
export function patchFor(before: Form, now: Form, data: OnboardingData): SetupPatch | null {
  const differs = (...keys: (keyof Form)[]) => keys.some((key) => !same(before[key], now[key]));
  const patch: SetupPatch = {}, work: NonNullable<SetupPatch["workPreferences"]> = {};
  if (differs("name")) patch.displayName = now.name.trim();
  if (differs("archetypeId", "customRole", "specialtyIds", "items")) Object.assign(work, { archetypeId: now.archetypeId, customRoleTitle: now.archetypeId === "custom" ? now.customRole.trim() : "", specialtyIds: now.specialtyIds, items: now.items });
  if (differs("voice")) work.voiceUpdatesEnabled = now.voice;
  if (Object.keys(work).length) patch.workPreferences = work;
  if (differs("arrangement", "days", "start", "end")) {
    const breaks = data.profile.schedule.breaks ?? [];
    patch.schedule = { ...(now.arrangement === "flexible" ? { arrangement: "flexible", shiftStart: null, shiftEnd: null, breaks: [] } : { arrangement: "scheduled", shiftStart: now.start, shiftEnd: now.end, breaks }), daysOfWeek: now.days } as OnboardingData["profile"]["schedule"];
  }
  if (differs("timezone")) patch.timezone = now.timezone;
  if (differs("notifications")) patch.notifications = { desktopEnabled: now.notifications };
  if (differs("exclusions")) patch.privacy = { sensitiveAppExclusions: [...new Set(now.exclusions.split(/[,\n]/).map((each) => each.trim()).filter(Boolean))].slice(0, 30) };
  const keys = Object.keys(patch); if (!keys.length) return null;
  // A name on its own is not an account setting, and the server says so if it is sent as one.
  return keys.length === 1 && patch.displayName !== undefined ? patch : { ...patch, revision: data.draft.revision, clientMutationKey: crypto.randomUUID() };
}

const isConflict = (error: unknown) => typeof error === "object" && error !== null && ((error as { conflict?: unknown }).conflict === true || (error as { status?: unknown }).status === 409);

/**
 * The person's own answers, behind the welcome's table. Each part they put back
 * is saved by itself through the same route Settings uses. Setup is never sent
 * again and nothing is agreed to again.
 */
export function useSetupCheck({ data, workspaceName, attendance, store, reduced }: { data: OnboardingData; workspaceName: string; attendance: AttendanceState; store: SetupStore; reduced: boolean }): Journey {
  // Read once: a refresh behind the scene must not rewrite what someone is typing.
  const record = useRef(data);
  const [original, setOriginal] = useState(() => formFrom(data));
  const saved = useRef(original);
  const [form, setForm] = useState(original);
  const [step, setStep] = useState<StepId>("connect");
  const [save, setSave] = useState<SaveState>("saved");
  const [problem, setProblem] = useState<(Issue & { at: number }) | null>(null);
  const [entering, setEntering] = useState(false);
  const latest = useRef({ form, store }); latest.current = { form, store };
  const timer = useRef(0), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; window.clearTimeout(timer.current); }; }, []);

  useEffect(() => { if (problem && !SETUP_STEPS.some((each) => issuesFor(each, form).some((issue) => issue.field === problem.field))) setProblem(null); }, [form, problem]);

  const busy = useRef(false), waiting = useRef<Form | null>(null);
  const send = useCallback(async (next: Form) => {
    if (busy.current) { waiting.current = next; return; }
    const patch = patchFor(saved.current, next, record.current);
    if (!patch) return setSave("saved");
    busy.current = true; setSave("saving");
    try {
      record.current = await latest.current.store.save(patch); saved.current = next;
      if (alive.current) setSave("saved");
    } catch (error) {
      if (alive.current) setSave(isConflict(error) ? "conflict" : "failed");
    } finally { busy.current = false; }
    const queued = waiting.current; waiting.current = null;
    if (queued) await again.current(queued);
  }, []);

  const again = useRef(send); again.current = send;

  const move = useCallback((next: StepId) => { setStep(next); setProblem(null); }, []);
  const confirm = useCallback(() => {
    if (!SETUP_STEPS.includes(step as SetupStep)) return false;
    // Nobody suggests details here, so a role described by hand starts from its own words.
    const next = step === "work" && form.archetypeId === "custom" && !form.items.length ? draftFromAnswers(form) : form;
    const issue = issuesFor(step as SetupStep, next)[0];
    if (issue) { setProblem({ ...issue, at: Date.now() }); return false; }
    if (save === "conflict") return false;
    setForm(next); void send(next); move("ready");
    return true;
  }, [form, move, save, send, step]);
  const enter = useCallback(() => {
    setEntering(true); window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setEntering(false); setStep("myday"); }, reduced ? 120 : 1300);
  }, [reduced]);
  const resolveConflict = useCallback(() => {
    setSave("saving");
    void latest.current.store.reload().then((next) => {
      if (!alive.current) return;
      record.current = next; saved.current = formFrom(next); setOriginal(saved.current); setForm(saved.current); setSave("saved");
    }, () => { if (alive.current) setSave("conflict"); });
  }, []);

  const workspace = useMemo(() => {
    const { organizationSetup: set, providerPrefill } = data;
    return { name: workspaceName, role: set.roleProfile?.name ?? providerPrefill.nifty.role, teams: set.teams.map((team) => team.name), managers: set.managers.map((each) => each.display_name), worktivity: providerPrefill.worktivity.mapped, suggestedArchetype: null };
  }, [data, workspaceName]);
  const { policy, screenshotPolicy: shots } = data;
  const nothing = () => {};
  return {
    step, form, original, save, problem, entering, workspace, move, confirm, enter, resolveConflict, retrySave: () => void send(form),
    done: [...SETUP_STEPS], archetype: ARCHETYPES.find((each) => each.id === form.archetypeId) ?? null,
    attendance: ATTENDANCE_COPY[attendance], onShift: attendance === "active" || attendance === "paused",
    policy: { ...POLICY, version: policy.version, purpose: policy.purpose, assurance: policy.assurance, retention: shots.retention, limitation: shots.limitation, sensitive: shots.sensitiveCapture },
    auth: { phase: "idle", failure: null, slow: false }, notice: null, submitting: false, submitError: null, resumed: false,
    patch: (next) => setForm((now) => ({ ...now, ...next })), revise: setForm,
    chooseArchetype: (id) => setForm((now) => withArchetype(now, id)), toggle: (key, value) => setForm((now) => withToggled(now, key, value)),
    dropItem: (item) => setForm((now) => withoutItem(now, item)), keepItem: (item) => setForm((now) => withItemBack(now, item)),
    addItem: (kind: ProfileItemKind, label) => setForm((now) => withItem(now, kind, label)),
    // Signing in and out belong to setup, which is behind them.
    connect: nothing, stopWaiting: nothing, restart: nothing,
  };
}
