/**
 * Which welcome plays when Work OS opens, and whether it does. The page the app
 * was about to open decides, not the person's role: someone who last worked in
 * Administration lands there and sees the administrator's, and an administrator
 * who last worked in My Day lands there and sees the employee's. `bootSurface`
 * has already settled that page, with the saved mode, setup and permissions
 * behind it.
 */
import type { BootSurface } from "../bootSurface";
import { ADMIN_GUIDE_VIEWS, type GuideState, type WelcomeKey } from "../guideState";

export type Welcome = "employee" | "admin";
/** A refresh returns to the page someone was on, and a reminder opens a record.
 *  Neither is the moment for a show; the next plain opening is. */
export type Launch = "open" | "refresh" | "link";
export const WELCOME_KEY: Record<Welcome, WelcomeKey> = { employee: "welcome_day", admin: "welcome_overview" };

export function welcomeFor(surface: BootSurface, launch: Launch): Welcome | null {
  const mine = surface === "admin" ? "admin" : surface === "workspace" ? "employee" : null;
  return launch === "open" ? mine : null;
}

/** The first build with the redesign reached people on this day (Nightly 0.5.73). */
export const REDESIGNED = { at: Date.parse("2026-12-21T23:41:34Z"), version: [0, 5, 73] } as const;
/** Someone who never saw the old pages has nothing to be shown. They did if the
 *  account was in use before the redesign, or this computer last ran a build
 *  from before it. */
export function knewTheOldOne(evidence: { submittedAt: string | null; guides: GuideState["guides"]; lastVersion: string | null }): boolean {
  const dates = [evidence.submittedAt, ...Object.values(evidence.guides)].map((at) => Date.parse(at ?? "")).filter(Number.isFinite);
  if (dates.some((at) => at < REDESIGNED.at)) return true;
  const parts = /^(\d+)\.(\d+)\.(\d+)/.exec(evidence.lastVersion ?? "")?.slice(1).map(Number);
  if (!parts) return false;
  const at = parts.findIndex((part, i) => part !== REDESIGNED.version[i]);
  return at >= 0 && parts[at]! < REDESIGNED.version[at]!;
}

/** An account that has never had an Administration page open, so nothing there
 *  has been set up by it. Finishing the setup, or leaving it, is recorded as
 *  having been welcomed to Overview. */
export const newToAdministration = (account: GuideState, submittedAt: string | null, lastVersion: string | null) =>
  !account.guides.welcome_overview && !ADMIN_GUIDE_VIEWS.some((view) => account.guides[view]) && !knewTheOldOne({ submittedAt, guides: account.guides, lastVersion });

/* This computer's own note, so an account that has seen it never waits to ask. */
const NOTE = "work-os.welcome.seen.v1";
type Shelf = Pick<Storage, "getItem" | "setItem">;
const notes = (shelf: Shelf | null): string[] => {
  try { const kept = JSON.parse(shelf?.getItem(NOTE) ?? "[]") as unknown; return Array.isArray(kept) ? kept.filter((each): each is string => typeof each === "string") : []; } catch { return []; }
};
export const noted = (shelf: Shelf | null, account: string, which: Welcome) => notes(shelf).includes(`${account}:${which}`);
export function note(shelf: Shelf | null, account: string, which: Welcome) {
  if (noted(shelf, account, which)) return;
  try { shelf?.setItem(NOTE, JSON.stringify([...notes(shelf), `${account}:${which}`].slice(-40))); } catch { /* the account's record still has it */ }
}

/** Survives a refresh and not a restart, so the second one can be told apart. */
const RUNNING = "work-os.running.v1";
export function readLaunch(shelf: Shelf | null): "open" | "refresh" {
  if (!shelf) return "refresh";
  try { if (shelf.getItem(RUNNING)) return "refresh"; shelf.setItem(RUNNING, "1"); return "open"; } catch { return "refresh"; }
}

export type Decision = "wait" | "none" | "setup" | Welcome;
/** The answer will be the same every time: they have seen it, or never knew the
 *  old one. Worth a note, so later starts don't wait to hear it again. An
 *  administrator's own setup isn't read here, so its absence proves nothing. */
export const settled = (which: Welcome, account: GuideState, submittedAt: string | null, lastVersion: string | null) =>
  !!account.guides[WELCOME_KEY[which]] || (submittedAt !== null && !knewTheOldOne({ submittedAt, guides: account.guides, lastVersion }));

/** One answer per launch. "wait" holds the loading screen, and only ever for
 *  someone this computer has no note of. */
export function decideWelcome(input: {
  surface: BootSurface;
  launch: "open" | "refresh";
  /** The page the app opened on is My Day or Overview, with nothing over it. */
  home: boolean;
  available: boolean;
  noted: (which: Welcome) => boolean;
  /** What the account has seen, once that is known, and whose it is. */
  account: GuideState | null;
  submittedAt: string | null;
  lastVersion: string | null;
  /** An administrator's setup can be shown here. It needs no title bar. */
  canSetUp?: boolean;
  /** Someone left it halfway on this computer, so a refresh goes back to it. */
  halfway?: boolean;
}): Decision {
  if (input.surface === "onboarding" || input.surface === "connect" || input.surface === "vault_failed") return "none";
  const settingUp = input.canSetUp === true && (input.launch === "open" || input.halfway === true);
  if ((input.launch !== "open" || !input.available) && !settingUp) return "none";
  if (input.surface !== "admin" && input.surface !== "workspace") return "wait";
  if (settingUp && input.surface === "admin" && !input.noted("admin")) {
    if (!input.account) return "wait";
    if (newToAdministration(input.account, input.submittedAt, input.lastVersion)) return "setup";
  }
  if (input.launch !== "open" || !input.available) return "none";
  const which = welcomeFor(input.surface, input.home ? "open" : "link");
  if (!which || input.noted(which)) return "none";
  if (!input.account) return "wait";
  if (input.account.guides[WELCOME_KEY[which]]) return "none";
  return knewTheOldOne({ submittedAt: input.submittedAt, guides: input.account.guides, lastVersion: input.lastVersion }) ? which : "none";
}
