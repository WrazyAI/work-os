import { useCallback, useEffect, useRef, useState } from "react";
import type { Issue, SaveState } from "../setup";
import { DESK_PAGES, gapsIn, keepAt, leftAt, teamsOf, whyNot, HalfDone, type DeskPage, type DeskStep, type DeskStore, type Role, type Workspace } from "./setup";

/** What the app gives an administrator's setup. */
export interface DeskHost {
  /** Whether Administration is new to this account. Null until that is known. */
  fresh: boolean | null;
  account: string | null;
  workspaceName: string;
  simulated: boolean;
  store: DeskStore;
  /** They have been shown it, whichever way they left. */
  finish: () => void;
}

export interface DeskSetup {
  step: DeskStep;
  /** Pages that have been gone through. None of them has to be. */
  done: DeskPage[];
  workspace: Workspace | null;
  workspaceName: string;
  simulated: boolean;
  /** The workspace couldn't be read. What is shown, if anything, is from before. */
  failed: boolean;
  /** What is being changed now, so only its own control waits. */
  busy: string | null;
  save: SaveState;
  problem: (Issue & { at: number }) | null;
  /** The last thing that was saved, for someone who can't see it change. */
  said: string;
  gaps: { lines: string[]; more: number } | "checking" | "unknown";
  draft: { email: string; role: Role; team: string };
  write: (next: Partial<DeskSetup["draft"]>) => void;
  reload: () => void;
  move: (step: DeskStep) => void;
  next: () => void;
  addMember: () => void;
  addTeam: () => void;
  join: (personId: string, teamId: string, name: string) => void;
  lead: (teamId: string, personId: string, name: string) => void;
  promote: (membershipId: string, teamId: string, name: string) => void;
  turn: (key: string, on: boolean, label: string) => void;
}

const shelf = () => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

/** Done with it, finished or not: no place is kept, and it isn't shown again. */
export function leaveDesk({ account, simulated, finish }: DeskHost) { if (account && !simulated) keepAt(shelf(), account, null); finish(); }

/**
 * An administrator's first pages. Each change is sent as it is made, so leaving
 * at any point loses nothing but a half-typed line, and a page can always be
 * passed: nothing here has to be finished to use Administration.
 */
export function useDeskSetup(host: DeskHost, open: boolean): DeskSetup {
  const latest = useRef(host); latest.current = host;
  const { account, simulated } = host, remembers = !simulated && account !== null;
  // Whose place it is goes with it, so one account's is never kept as another's.
  const [place, setPlace] = useState<{ step: DeskStep; of: string | null }>({ step: "hello", of: account }), { step } = place, setStep = useCallback((to: DeskStep) => setPlace({ step: to, of: latest.current.account }), []);
  const [done, setDone] = useState<DeskPage[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null), [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null), [save, setSave] = useState<SaveState>("saved");
  const [problem, setProblem] = useState<DeskSetup["problem"]>(null), [said, setSaid] = useState("");
  const [gaps, setGaps] = useState<DeskSetup["gaps"]>("checking");
  const [draft, setDraft] = useState<DeskSetup["draft"]>({ email: "", role: "employee", team: "" });
  const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current; setFailed(false);
    try { const next = await latest.current.store.load(); if (alive.current && mine === asked.current) setWorkspace(next); } catch { if (alive.current && mine === asked.current) setFailed(true); }
  }, []);
  const begun = useRef<{ of: string | null } | null>(null), working = useRef<object | null>(null);
  useEffect(() => {
    if (!open || begun.current?.of === account) return;
    // Someone else has signed in: nothing of the last person's stays.
    if (begun.current) { working.current = null; setStep("hello"); setDone([]); setWorkspace(null); setBusy(null); setSave("saved"); setProblem(null); setSaid(""); setGaps("checking"); setDraft({ email: "", role: "employee", team: "" }); }
    begun.current = { of: account }; void load();
    const at = remembers ? leftAt(shelf(), account) : null;
    if (at && at !== "hello") { setStep(at); setDone(DESK_PAGES.slice(0, at === "done" ? DESK_PAGES.length : DESK_PAGES.indexOf(at as DeskPage))); }
  }, [account, load, open, remembers, setStep]);
  useEffect(() => { if (open && remembers && place.of === account && place.step !== "myday") keepAt(shelf(), account!, place.step); }, [account, open, place, remembers]);

  const checked = useRef(0);
  const check = useCallback(() => {
    const mine = ++checked.current, answer = (found: DeskSetup["gaps"]) => { if (alive.current && mine === checked.current) setGaps(found); };
    setGaps("checking");
    latest.current.store.check().then(({ issues }) => answer(gapsIn(issues)), () => answer("unknown"));
  }, []);
  useEffect(() => { if (open && step === "done") check(); }, [check, open, step]);

  const move = useCallback((to: DeskStep) => {
    setProblem(null); setSaid(""); setSave("saved"); setStep(to);
    if (to === "myday") leaveDesk(latest.current);
  }, [setStep]);

  /** One change at a time: what is on the page is always what the workspace said last. */
  const change = (key: string, field: string, act: () => Promise<unknown>, then: { said: string; after?: () => void }) => {
    if (working.current) return;
    const mine = {}, still = () => alive.current && working.current === mine;
    working.current = mine; setBusy(key); setSave("saving"); setProblem(null); setSaid("");
    void act().then(async () => {
      if (!still()) return;
      then.after?.(); await load();
      if (still()) { setSave("saved"); setSaid(then.said); }
    }, (error: unknown) => { if (still()) { setSave("failed"); setProblem({ field, message: whyNot(error), at: Date.now() }); void load(); } })
      .finally(() => { if (still()) { working.current = null; setBusy(null); } });
  };
  const missing = (field: string, message: string) => setProblem({ field, message, at: Date.now() });

  return {
    step, done, workspace, workspaceName: host.workspaceName, simulated, failed, busy, save, problem, said, gaps, draft,
    write: (next) => { setDraft((now) => ({ ...now, ...next })); setProblem(null); setSave("saved"); },
    reload: () => void load(), move,
    next: () => {
      const at = step as DeskPage; setDone((now) => (now.includes(at) ? now : [...now, at]));
      move(DESK_PAGES[DESK_PAGES.indexOf(at) + 1] ?? "done");
    },
    addMember: () => {
      const email = draft.email.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return missing("email", "Add their full email address.");
      change("member", "email", () => latest.current.store.change({ type: "membership", email, role: draft.role }), { said: `${email} was added.`, after: () => setDraft((now) => (now.email === draft.email ? { ...now, email: "", role: now.role === draft.role ? "employee" : now.role } : now)) });
    },
    addTeam: () => {
      const name = draft.team.trim();
      if (!name) return missing("team", "Give the team a name.");
      if (workspace && teamsOf(workspace).some((team) => team.name.toLowerCase() === name.toLowerCase())) return missing("team", "There’s already a team with that name.");
      change("team", "team", () => latest.current.store.change({ type: "team", name }), { said: `${name} was created.`, after: () => setDraft((now) => (now.team === draft.team ? { ...now, team: "" } : now)) });
    },
    join: (personId, teamId, name) => change(`join:${personId}`, `join:${personId}`, () => latest.current.store.change({ type: "team_member", team_id: teamId, person_id: personId, is_manager: false }), { said: `${name} is in the team.` }),
    lead: (teamId, personId, name) => {
      const before = workspace && teamsOf(workspace).find((team) => team.id === teamId)?.leads[0];
      // The new manager first, so the team is never left without one halfway.
      change(`lead:${teamId}`, `lead:${teamId}`, async () => {
        await latest.current.store.change({ type: "team_member", team_id: teamId, person_id: personId, is_manager: true });
        if (before && before.id !== personId) await latest.current.store.change({ type: "team_member", team_id: teamId, person_id: before.id, is_manager: false })
          .catch(() => { throw new HalfDone(`${name} manages the team now, and ${before.name} still does too. Choose ${name} again to finish.`); });
      }, { said: `${name} manages the team.` });
    },
    promote: (membershipId, teamId, name) => change(`promote:${membershipId}`, `lead:${teamId}`, () => latest.current.store.promote(membershipId), { said: `${name} is a Manager.` }),
    turn: (key, on, label) => change(`turn:${key}`, `turn:${key}`, () => latest.current.store.record({ [key]: on }), { said: `${label} is ${on ? "on" : "off"}.` }),
  };
}
