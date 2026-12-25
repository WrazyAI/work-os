import { useCallback, useEffect, useRef, useState } from "react";
import type { BootSurface } from "../bootSurface";
import type { GuideState, WelcomeKey } from "../guideState";
import { readAnnouncedVersion } from "../whatsNew";
import { halfway } from "./desk/setup";
import { WELCOME_KEY, decideWelcome, newToAdministration, note, noted, readLaunch, settled, type Decision, type Welcome } from "./launch";
import { loadWelcome } from "./welcomeCode";

const shelf = (which: "localStorage" | "sessionStorage") => { try { return typeof window === "undefined" ? null : window[which]; } catch { return null; } };
/** Read once as the window loads, before the update notice writes the new version. */
const LAUNCH = readLaunch(shelf("sessionStorage"));
const LAST_VERSION = readAnnouncedVersion();
/** Development only: `?welcome=day` or `?welcome=overview` plays one on any fixture. */
const asked = import.meta.env.DEV && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("welcome") : null;
const FORCED: Welcome | null = asked === "day" ? "employee" : asked === "overview" ? "admin" : null;

/** The longest the loading screen stays for the account's answer, and then for
 *  the scene to be there and drawn: files on this computer, late only when it is busy. */
export const HOLD_LIMIT_MS = 1500, SCENE_LIMIT_MS = 3000;

/**
 * Decides once per launch whether a welcome plays over the page being opened,
 * and records it for the account once the person has been told.
 */
export function useWelcome(input: {
  surface: BootSurface;
  home: boolean;
  available: boolean;
  accountId: string | null;
  account: GuideState | null;
  submittedAt: string | null;
  record: (key: WelcomeKey) => void;
  /** The debugger's: plays one now, whoever has seen it, and records nothing. */
  staged?: { which: Welcome | "setup"; take: number } | null;
  canSetUp: boolean;
}) {
  const { surface, home, available, accountId, account, submittedAt, record, staged = null, canSetUp } = input;
  const [decision, setDecision] = useState<Decision>("wait");
  const [ready, setReady] = useState(false), [drew, setDrew] = useState(false), [over, setOver] = useState(false);
  const loaded = useRef(false);
  const onPage = surface === "admin" || surface === "workspace";

  // Decided while the loading screen is still up. An effect would be a frame late.
  let now = decision;
  if (now === "wait") {
    const forced = !FORCED ? null : !onPage ? "wait" : FORCED === (surface === "admin" ? "admin" : "employee") ? FORCED : null;
    now = forced ?? decideWelcome({ surface, launch: LAUNCH, home, available, canSetUp, halfway: halfway(shelf("localStorage")), account: accountId ? account : null, submittedAt, lastVersion: LAST_VERSION, noted: (which) => accountId !== null && noted(shelf("localStorage"), accountId, which) });
    if (now !== "wait") setDecision(now);
  }
  const mine: Welcome | null = surface === "admin" ? "admin" : surface === "workspace" ? "employee" : null;
  const [stage, setStage] = useState(0), cue = staged && (staged.which === "setup" ? "admin" : staged.which) === mine ? staged.take : 0;
  if (cue !== stage) { setStage(cue); now = cue ? staged!.which : "none"; setDecision(now); setOver(!cue); setDrew(false); }
  const playing = now !== "wait" && now !== "none" && now !== "setup" && !over ? now : null;

  useEffect(() => {
    if (now === "none" && mine && accountId && account && !FORCED && !staged && !(mine === "admin" && canSetUp && newToAdministration(account, submittedAt, LAST_VERSION)) && settled(mine, account, submittedAt, LAST_VERSION)) note(shelf("localStorage"), accountId, mine);
  }, [account, accountId, canSetUp, mine, now, staged, submittedAt]);

  // Ahead of the page, so a slow computer spends none of the hold on it. Someone
  // whose computer has a note never loads the scene at all.
  const early = now === "wait" && accountId !== null && !noted(shelf("localStorage"), accountId, "employee") && !noted(shelf("localStorage"), accountId, "admin");
  useEffect(() => { if (early) void loadWelcome().catch(() => undefined); }, [early]);
  useEffect(() => {
    if (!playing) return;
    let gone = false;
    void loadWelcome().then(() => { if (!gone) { loaded.current = true; setReady(true); } }, () => { if (!gone) setOver(true); });
    return () => { gone = true; };
  }, [playing]);
  const deciding = now === "wait";
  // The page is under the loading screen, so that stays until the old page covers it.
  const holding = onPage && (now === "wait" || (playing !== null && !(ready && drew)));
  useEffect(() => {
    if (!holding) return;
    // Late is the same as never: the page opens, and the next plain opening tries again.
    // A busy computer can run this after the scene has arrived, so it asks.
    const id = window.setTimeout(() => { if (loaded.current) return setDrew(true); setDecision("none"); setOver(true); }, deciding ? HOLD_LIMIT_MS : SCENE_LIMIT_MS);
    return () => window.clearTimeout(id);
  }, [deciding, holding]);

  const latest = useRef({ accountId, record, playing, stage }); latest.current = { accountId, record, playing, stage };
  const seen = useCallback(() => {
    const { accountId, record, playing, stage } = latest.current;
    if (!playing || !accountId || FORCED || stage) return;
    note(shelf("localStorage"), accountId, playing); record(WELCOME_KEY[playing]);
  }, []);
  const drawn = useCallback(() => setDrew(true), []);
  const end = useCallback(() => { seen(); setOver(true); }, [seen]);
  // The page it was about has gone: signed out, or switched to the other one.
  const left = playing !== null && surface !== (playing === "admin" ? "admin" : "workspace");
  useEffect(() => { if (left) setOver(true); }, [left]);

  // Signing in here for the first time reaches Administration later than this decides.
  const admin = accountId !== null && account !== null ? !noted(shelf("localStorage"), accountId, "admin") && newToAdministration(account, submittedAt, LAST_VERSION) : null;
  const setUp = useCallback(() => {
    const { accountId, record, stage } = latest.current; setOver(true);
    if (!accountId || stage) return;
    note(shelf("localStorage"), accountId, "admin"); record(WELCOME_KEY.admin);
  }, []);

  return { /** Administration is new to them, and its setup is what opens. */ setup: now === "setup" && !over && surface === "admin", newAdmin: canSetUp ? admin : false, setUp,
    playing: ready && !left ? playing : null, holding, /** Nothing else should open by itself. */ busy: now === "wait" || (playing !== null && !left), drawn, seen, end };
}
