import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProfileItemKind } from "@wrazy/work-os-shared/onboarding";
import type { BootSurface } from "../bootSurface";
import type { AttendanceProjection, OnboardingData } from "../types";
import {
  ARCHETYPES, ATTENDANCE_COPY, POLICY, SETUP_STEPS, issuesFor, takeCatalog, withArchetype, withItem, withItemBack, withToggled, withoutItem,
  type AuthFailure, type AuthPhase, type Form, type Issue, type Journey, type SaveState, type SetupStep, type StepId, type Workspace,
} from "./setup";
import { draftFromAnswers, drafting } from "./suggestions";
import { createDraftSaver, draftBody, firstRunForm, resumeAt, stepToKeep, submission, type Saved } from "./firstRunDraft";
import { isConflict, policyFrom, workspaceFrom } from "./useSetupCheck";
import type { DeskHost } from "./desk/useDeskSetup";

/** The app, as first run sees it: where it is, and what it can do. */
export interface FirstRunHost {
  surface: BootSurface;
  data: OnboardingData | null;
  workspaceName: string;
  onShift: boolean;
  /** They have used Work OS on this computer before. */
  known: boolean;
  simulated: boolean;
  auth: { opening: boolean; awaiting: boolean; failure: AuthFailure | null; notice: string | null; address: string };
  connect: () => void;
  reopen: () => void;
  stop: () => void;
  signInLink: () => Promise<string>;
  saveServer: (address: string) => Promise<string>;
  signOut: () => void;
  saveDraft: (body: Record<string, unknown>) => Promise<Saved>;
  reload: () => Promise<OnboardingData>;
  submit: (body: Record<string, unknown>) => Promise<AttendanceProjection | undefined>;
  /** Loads the workspace, now that setup lets it be read. */
  refresh: () => Promise<unknown>;
  suggest?: Journey["suggest"];
  /** What comes next for someone whose app opens on Administration. */
  desk: DeskHost;
}

const BLANK: Form = { name: "", email: "", archetypeId: "", customRole: "", specialtyIds: [], offered: [], offeredFor: "", draftedFor: "", items: [], removed: [], arrangement: "scheduled", days: [], start: "", end: "", breaks: [], timezone: "", notifications: true, voice: false, exclusions: "", consent: false };
const NOWHERE: Workspace = { name: "your workspace", role: null, teams: [], managers: [], worktivity: false, suggestedArchetype: null };
const SAVE_AFTER = 700, WAIT_IS_LONG = 20_000, LOAD_IS_LONG = 12_000;

/** Everything read from a record at once, so no frame shows half of it. */
function opening(data: OnboardingData | null) {
  if (!data?.onboardingRequired) return null;
  takeCatalog(data.catalog?.archetypes);
  const form = firstRunForm(data);
  return { form, ...resumeAt(data, form) };
}

/** First-run setup with real answers behind it. */
export function useFirstRun(host: FirstRunHost, { reduced, dayReady }: { reduced: boolean; dayReady: boolean }): Journey & { begun: boolean } {
  const { surface, data, auth } = host, signedIn = surface !== "connect";
  const latest = useRef(host); latest.current = host;
  // Someone who left halfway goes straight back. Anyone else is met first.
  const [first] = useState(() => (signedIn ? opening(data) : null)), [straight] = useState(() => (first && data!.draft.updatedAt ? first : null));
  const [whose, setWhose] = useState<string | null>(() => (first ? data!.profile.email : null));
  const [step, setStep] = useState<StepId>(straight?.step ?? "connect");
  const [form, setForm] = useState<Form>(first?.form ?? BLANK);
  const [done, setDone] = useState<SetupStep[]>(first?.done ?? []);
  const [resumed, setResumed] = useState(straight?.resumed ?? false);
  const [met, setMet] = useState(Boolean(first));
  const [save, setSave] = useState<SaveState>("saved");
  const [problem, setProblem] = useState<(Issue & { at: number }) | null>(null);
  const [submitting, setSubmitting] = useState(false), [submitError, setSubmitError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false), [askEmail, setAskEmail] = useState(Boolean(first && !first.form.email));
  /** An address the server turned down. Correct in form, so only it can say so. */
  const [refused, setRefused] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<AttendanceProjection | undefined>();
  const [stopped, setStopped] = useState(false), [slow, setSlow] = useState(false);
  const record = useRef(data); if (data) record.current = data;

  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const makeSaver = (revision: number) => createDraftSaver({
    save: (body) => latest.current.saveDraft(body), reload: () => latest.current.reload(), state: (state) => { if (alive.current) setSave(state); },
  }, revision);
  const saver = useRef<ReturnType<typeof makeSaver> | null>(null); saver.current ??= makeSaver(data?.draft.revision ?? 0);
  /** The answers as last sent or read. Only a difference is worth a request. */
  const kept = useRef<string | null>(null);
  const sign = (form: Form, done: SetupStep[]) => (record.current ? JSON.stringify(draftBody(form, stepToKeep(done), record.current)) : "");
  if (kept.current === null) kept.current = first ? sign(first.form, first.done) : "";

  const take = useCallback((next: OnboardingData) => {
    const from = opening(next); if (!from) return null;
    record.current = next; saver.current = makeSaver(next.draft.revision);
    setForm(from.form); setDone(from.done); setAskEmail(!from.form.email); setProblem(null); setSubmitError(null); setSave("saved");
    kept.current = sign(from.form, from.done);
    return from;
  }, []);

  /* Coming and going ------------------------------------------------------- */
  const email = data?.profile.email ?? null, required = data?.onboardingRequired === true;
  // Signed out on purpose: nothing of theirs stays for whoever is next.
  useEffect(() => { if (!signedIn && !data) { setWhose(null); setForm(BLANK); setDone([]); setResumed(false); setAttendance(undefined); kept.current = ""; } }, [data, signedIn]);
  useEffect(() => { if (!signedIn) { setStep("connect"); setMet(false); setSubmitting(false); setEntering(false); setProblem(null); } }, [signedIn]);
  useEffect(() => {
    if (!signedIn || !required || met) return;
    // The same person, signed out by the server, still has their answers here.
    // Whatever was still on its way when that happened is sent again.
    if (whose !== email) { take(data!); setWhose(email); } else kept.current = "";
    setMet(true);
  }, [data, email, met, required, signedIn, take, whose]);
  const greeting = signedIn && met && step === "connect";
  const doneNow = useRef(done); doneNow.current = done;
  useEffect(() => {
    if (!greeting) return;
    const id = window.setTimeout(() => {
      setResumed(doneNow.current.length > 0);
      setStep(SETUP_STEPS.find((each) => !doneNow.current.includes(each)) ?? "privacy");
    }, reduced ? 1100 : 1500);
    return () => window.clearTimeout(id);
  }, [greeting, reduced]);
  // Finished somewhere else, or by a request whose answer was lost.
  const finished = signedIn && met && data !== null && !required;
  useEffect(() => { if (finished && !submitting && step !== "ready" && step !== "myday") { setDone([...SETUP_STEPS]); setStep("ready"); } }, [finished, step, submitting]);

  /* Signing in ------------------------------------------------------------- */
  const phase: AuthPhase = signedIn ? (met ? "connected" : "finishing") : auth.opening ? "opening" : auth.awaiting ? "waiting" : auth.failure || stopped ? "failed" : "idle";
  useEffect(() => {
    setSlow(false);
    if (phase !== "waiting" && phase !== "finishing") return;
    const id = window.setTimeout(() => setSlow(true), phase === "waiting" ? WAIT_IS_LONG : LOAD_IS_LONG);
    return () => window.clearTimeout(id);
  }, [phase]);
  useEffect(() => { if (phase !== "failed" && phase !== "idle") setStopped(false); }, [phase]);

  /* Answers ---------------------------------------------------------------- */
  const coming = Boolean(host.suggest) && drafting(form);
  const issues = (each: SetupStep, answers: Form): Issue[] => [...issuesFor(each, answers, coming), ...(each === "you" && refused !== null && answers.email.trim() === refused ? [{ field: "email", message: "That isn’t the work email your administrator added. Enter that one." }] : [])];
  useEffect(() => { if (problem && !SETUP_STEPS.some((each) => issues(each, form).some((issue) => issue.field === problem.field))) setProblem(null); }, [coming, form, problem]); // eslint-disable-line react-hooks/exhaustive-deps
  const editing = SETUP_STEPS.includes(step as SetupStep) && !submitting;
  useEffect(() => {
    if (!editing || save === "conflict" || !record.current) return;
    const now = sign(form, done); if (now === kept.current) return;
    const id = window.setTimeout(() => { kept.current = now; void saver.current!.save(draftBody(form, stepToKeep(done), record.current!)); }, SAVE_AFTER);
    return () => window.clearTimeout(id);
    // A save that ends doesn't start another.
  }, [form, done, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = useCallback((next: StepId) => { setStep(next); setProblem(null); setSubmitError(null); }, []);
  const patch = useCallback((next: Partial<Form>) => { setForm((now) => ({ ...now, ...next })); setResumed(false); }, []);

  const send = async (answers: Form) => {
    setSubmitting(true); setSubmitError(null);
    const record0 = record.current!, fail = (message: string) => { setSubmitting(false); setSubmitError(message); };
    const complete = (seen?: AttendanceProjection) => { setAttendance(seen); setDone([...SETUP_STEPS]); setSubmitting(false); move("ready"); void load(); };
    // The draft goes first, so what is submitted follows on from what is saved.
    const state = await saver.current!.save(draftBody(answers, "safe", record0));
    kept.current = sign(answers, SETUP_STEPS.filter((each) => each !== "privacy"));
    if (!alive.current) return;
    if (state === "offline") return fail("You’re offline, so setup can’t finish yet. Your answers are still here. Try again when you’re back.");
    if (state !== "saved") return fail(state === "conflict" ? "Your setup changed on another device. Load the latest, then finish." : "Work OS couldn’t save your setup. Your answers are still here. Try again.");
    try {
      const seen = await latest.current.submit({ ...submission(answers, record0), revision: saver.current!.revision(), clientMutationKey: crypto.randomUUID() });
      if (alive.current) complete(seen);
    } catch (error) {
      if (!alive.current) return;
      const status = (error as { status?: number | null } | null)?.status ?? null, message = error instanceof Error ? error.message : "";
      if (/mapped work email/i.test(message)) {
        setSubmitting(false); setAskEmail(true); setRefused(answers.email.trim()); setDone((now) => now.filter((each) => each !== "you")); move("you");
        return setProblem({ field: "email", message: "That isn’t the work email your administrator added. Enter that one.", at: Date.now() });
      }
      // No answer isn't a no. Ask what happened before saying it failed.
      const now = status === null || isConflict(error) ? await latest.current.reload().catch(() => null) : null;
      if (!alive.current) return;
      if (now && !now.onboardingRequired) return complete();
      if (isConflict(error)) setSave("conflict");
      fail(isConflict(error) ? "Your setup changed on another device. Load the latest, then finish." : status === 400 && message ? message : "Work OS couldn’t save your setup. Your answers are still here. Try again.");
    }
  };

  /** My Day, behind the finished board. */
  const loading = useRef(false);
  const load = async () => {
    if (loading.current) return;
    loading.current = true; setSubmitError(null);
    try { await latest.current.refresh(); } catch { if (alive.current) setSubmitError("My Day didn’t load. Your setup is saved. Try again."); } finally { loading.current = false; }
  };

  const confirm = () => {
    if (!editing) return false;
    const at = step as SetupStep;
    // Where nobody can suggest details, the person's own words are the list.
    const answers = at === "work" && !host.suggest && form.archetypeId === "custom" && !form.items.length ? draftFromAnswers(form) : form;
    const issue = issues(at, answers)[0];
    if (issue) { setProblem({ ...issue, at: Date.now() }); return false; }
    if (save === "conflict") return false;
    if (answers !== form) setForm(answers);
    const next = SETUP_STEPS.filter((each) => each === at || done.includes(each));
    // Any page can be the last one placed, so they are all checked before sending.
    const open = SETUP_STEPS.find((each) => !next.includes(each) || issues(each, answers).length);
    setDone(open ? next.filter((each) => each !== open) : next);
    if (open) { const after = SETUP_STEPS.slice(SETUP_STEPS.indexOf(at) + 1).find((each) => !next.includes(each)); move(after ?? open); return true; }
    const last = drafting(answers) ? draftFromAnswers(answers) : answers;
    if (last !== answers) setForm(last);
    void send(last);
    return true;
  };

  const timer = useRef(0); useEffect(() => () => window.clearTimeout(timer.current), []);
  const enter = () => {
    if (entering) return;
    if (!dayReady) { void load(); return; }
    setEntering(true);
    timer.current = window.setTimeout(() => { setEntering(false); setStep("myday"); }, reduced ? 120 : 1300);
  };
  const resolveConflict = () => {
    setSave("saving"); setSubmitError(null);
    void latest.current.reload().then((next) => { if (!alive.current) return; const from = take(next); if (from) { setResumed(false); setStep(from.step); } }, () => { if (alive.current) setSave("conflict"); });
  };

  const workspace = useMemo(() => (data ? { ...workspaceFrom(data, host.workspaceName), suggestedArchetype: data.draft.updatedAt ? null : data.profile.workPreferences.inferredArchetypeId } : NOWHERE), [data, host.workspaceName]);
  const state = attendance?.state ?? "unknown", copy = ATTENDANCE_COPY[state];
  return {
    begun: met, step, form, done, workspace, archetype: ARCHETYPES.find((each) => each.id === form.archetypeId) ?? null,
    attendance: { title: copy.title, body: `${attendance?.message || copy.body}${attendance?.stale ? " This is the last status seen; a newer one is on its way." : ""}` },
    onShift: host.onShift, policy: data ? policyFrom(data) : POLICY,
    auth: { phase, failure: phase === "failed" ? auth.failure ?? "cancelled" : null, slow }, notice: auth.notice, known: host.known,
    save, problem, submitting, submitError, entering, resumed, askEmail, dayReady, simulated: host.simulated,
    patch, revise: setForm, move: (next) => { if (!submitting) move(next); }, confirm, enter, resolveConflict,
    connect: () => (signedIn ? void host.refresh().catch(() => undefined) : host.connect()),
    reopen: host.reopen, stopWaiting: () => { setStopped(true); host.stop(); }, signInLink: host.signInLink, server: { address: auth.address, save: host.saveServer }, restart: host.signOut,
    retrySave: () => { if (record.current) void saver.current!.save(draftBody(form, stepToKeep(done), record.current)); },
    chooseArchetype: (id) => { setResumed(false); setForm((now) => withArchetype(now, id)); }, toggle: (key, value) => setForm((now) => withToggled(now, key, value)),
    dropItem: (item) => setForm((now) => withoutItem(now, item)), keepItem: (item) => setForm((now) => withItemBack(now, item)),
    addItem: (kind: ProfileItemKind, label) => setForm((now) => withItem(now, kind, label)),
    suggest: host.suggest,
  };
}
