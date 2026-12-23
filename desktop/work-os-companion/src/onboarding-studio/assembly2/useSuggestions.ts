import { useCallback, useEffect, useRef, useState } from "react";
import type { Journey } from "../journey";
import { addSpecialty, detailsKey, draft, draftFromAnswers, drafting, LIMITS, offer, picksOf, roleOf, type Details, type SuggestRequest } from "../suggestions";

/** How long someone pauses before Otto takes it that they have finished. */
const PAUSE = 800;

/**
 * Suggestions for a role described by hand. They are asked for once typing or
 * picking settles, dropped when the answer they were for changes, and kept for
 * the visit so going back is instant. Nothing here holds up the page: it lives
 * above the pages, so a late answer still lands after the person moves on.
 */
export function useSuggestions(j: Journey) {
  const { form, revise, submitting } = j;
  const role = roleOf(form), key = detailsKey(form), due = drafting(form);
  const [names, setNames] = useState<"idle" | "waiting" | "none" | "failed">("idle");
  const [details, setDetails] = useState<"idle" | "waiting" | "failed">("idle");
  const [attempt, setAttempt] = useState(0);
  const [hurry, setHurry] = useState("");
  const answers = useRef({ names: new Map<string, string[]>(), details: new Map<string, Details>() });
  const latest = useRef({ mode: j.scenario.suggest, form }); latest.current = { mode: j.scenario.suggest, form };

  useEffect(() => {
    setNames("idle");
    if (role.length < LIMITS.least) return;
    if (latest.current.form.offeredFor === role) return;
    const known = answers.current.names.get(role.toLowerCase());
    const take = (list: string[]) => { revise((now) => offer(now, role, list)); setNames(list.length ? "idle" : "none"); };
    if (known) return take(known);
    return after(hurry === role ? 0 : PAUSE, () => setNames("waiting"), (signal) => request<{ specialties: string[] }>({ want: "specialties", role }, latest.current.mode, signal),
      ({ specialties }) => { answers.current.names.set(role.toLowerCase(), specialties); take(specialties); }, () => setNames("failed"));
  }, [role, hurry, attempt, revise]);

  useEffect(() => {
    setDetails((now) => (due || now !== "failed" ? "idle" : now));
    if (!due) return;
    const known = answers.current.details.get(key);
    // An answer with nothing in it is not a list to hand someone.
    const take = (list: Details) => revise((now) => (detailsKey(now) !== key ? now : Object.values(list).some((each) => each.length) ? draft(now, key, list) : draftFromAnswers(now)));
    if (known) return take(known);
    return after(hurry === role ? 0 : PAUSE, () => setDetails("waiting"), (signal) => request<Details>({ want: "details", role, specialties: picksOf(latest.current.form) }, latest.current.mode, signal),
      (list) => { answers.current.details.set(key, list); take(list); setDetails("idle"); },
      () => { revise((now) => (detailsKey(now) === key ? draftFromAnswers(now) : now)); setDetails("failed"); });
  }, [key, due, role, hurry, attempt, revise]);

  // Setup can be finished before the details arrive. Send what the person gave.
  useEffect(() => { if (submitting && due) revise(draftFromAnswers); }, [submitting, due, revise]);

  const retry = useCallback(() => {
    setHurry(role);
    revise((now) => ({ ...now, draftedFor: details === "failed" ? "" : now.draftedFor }));
    setAttempt((count) => count + 1);
  }, [details, revise, role]);

  return {
    names, details, retry,
    /** Asks now instead of after the pause. False when there is nothing to ask. */
    ask: () => { if (role.length < LIMITS.least || form.offeredFor === role || hurry === role || names !== "idle") return false; setHurry(role); return true; },
    add: (text: string) => revise((now) => addSpecialty(now, text)),
  };
}
export type Suggestions = ReturnType<typeof useSuggestions>;

/** Waits, asks, and forgets the answer if it is no longer wanted. */
function after<T>(wait: number, begin: () => void, run: (signal: AbortSignal) => Promise<T>, done: (value: T) => void, failed: () => void) {
  const stop = new AbortController();
  const id = setTimeout(() => {
    begin();
    run(stop.signal).then((value) => { if (!stop.signal.aborted) done(value); }, () => { if (!stop.signal.aborted) failed(); });
  }, wait);
  return () => { clearTimeout(id); stop.abort(); };
}

async function request<T>(body: SuggestRequest, mode: Journey["scenario"]["suggest"], signal: AbortSignal): Promise<T> {
  if (mode !== "live") await new Promise((resolve) => setTimeout(resolve, mode === "slow" ? 6000 : 900));
  if (mode === "fail") throw new Error("Simulated: suggestions unavailable");
  const response = await fetch("/__studio/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
  if (!response.ok) throw new Error(`suggestions answered ${response.status}`);
  return await response.json() as T;
}
