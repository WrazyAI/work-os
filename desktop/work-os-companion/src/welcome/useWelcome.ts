import { useCallback, useEffect, useRef, useState } from "react";
import type { BootSurface } from "../bootSurface";
import type { GuideState, WelcomeKey } from "../guideState";
import { readAnnouncedVersion } from "../whatsNew";
import { WELCOME_KEY, decideWelcome, note, noted, readLaunch, settled, type Decision, type Welcome } from "./launch";

const shelf = (which: "localStorage" | "sessionStorage") => { try { return typeof window === "undefined" ? null : window[which]; } catch { return null; } };
/** Read once as the window loads, before the update notice writes the new version. */
const LAUNCH = readLaunch(shelf("sessionStorage"));
const LAST_VERSION = readAnnouncedVersion();
/** Development only: `?welcome=day` or `?welcome=overview` plays one on any fixture. */
const asked = import.meta.env.DEV && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("welcome") : null;
const FORCED: Welcome | null = asked === "day" ? "employee" : asked === "overview" ? "admin" : null;

/** The longest the loading screen stays for an answer or for the scene's code. */
export const HOLD_LIMIT_MS = 1500;
const scene = () => import("./RedesignWelcome");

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
}) {
  const { surface, home, available, accountId, account, submittedAt, record } = input;
  const [decision, setDecision] = useState<Decision>("wait");
  const [ready, setReady] = useState(false), [over, setOver] = useState(false);
  const onPage = surface === "admin" || surface === "workspace";

  // Decided while the loading screen is still up. An effect would be a frame late.
  let now = decision;
  if (now === "wait") {
    const forced = FORCED && onPage && FORCED === (surface === "admin" ? "admin" : "employee") ? FORCED : null;
    now = forced ?? decideWelcome({ surface, launch: LAUNCH, home, available, account: accountId ? account : null, submittedAt, lastVersion: LAST_VERSION, noted: (which) => accountId !== null && noted(shelf("localStorage"), accountId, which) });
    if (now !== "wait") setDecision(now);
  }
  const playing = now !== "wait" && now !== "none" && !over ? now : null;

  const mine: Welcome | null = surface === "admin" ? "admin" : surface === "workspace" ? "employee" : null;
  useEffect(() => {
    if (now === "none" && mine && accountId && account && !FORCED && settled(mine, account, submittedAt, LAST_VERSION)) note(shelf("localStorage"), accountId, mine);
  }, [account, accountId, mine, now, submittedAt]);

  // Ahead of the page, so a slow computer spends none of the hold on it. Someone
  // whose computer has a note never loads the scene at all.
  const early = now === "wait" && accountId !== null && !noted(shelf("localStorage"), accountId, "employee") && !noted(shelf("localStorage"), accountId, "admin");
  useEffect(() => { if (early) void scene().catch(() => undefined); }, [early]);
  useEffect(() => {
    if (!playing) return;
    let gone = false;
    void scene().then(() => { if (!gone) setReady(true); }, () => { if (!gone) setOver(true); });
    return () => { gone = true; };
  }, [playing]);
  const holding = onPage && (now === "wait" || (playing !== null && !ready));
  useEffect(() => {
    if (!holding) return;
    // Late is the same as never: the page opens, and the next plain opening tries again.
    const id = window.setTimeout(() => { setDecision("none"); setOver(true); }, HOLD_LIMIT_MS);
    return () => window.clearTimeout(id);
  }, [holding]);

  const latest = useRef({ accountId, record, playing }); latest.current = { accountId, record, playing };
  const seen = useCallback(() => {
    const { accountId, record, playing } = latest.current;
    if (!playing || !accountId || FORCED) return;
    note(shelf("localStorage"), accountId, playing); record(WELCOME_KEY[playing]);
  }, []);
  const end = useCallback(() => { seen(); setOver(true); }, [seen]);
  // The page it was about has gone: signed out, or switched to the other one.
  const left = playing !== null && surface !== (playing === "admin" ? "admin" : "workspace");
  useEffect(() => { if (left) setOver(true); }, [left]);

  return { playing: ready && !left ? playing : null, holding, /** Nothing else should open by itself. */ busy: now === "wait" || (playing !== null && !left), seen, end };
}
