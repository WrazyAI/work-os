import { useCallback, useLayoutEffect, useRef, useState, type SetStateAction } from "react";
import { newMemory, type InsightsMemory } from "./insights/view";
import { todayIso } from "./data";
import type { DecisionNotes } from "./ReviewDialogs";
import type { AdminSectionFocus } from "./types";

/** Where the reader left one admin page. Mutable on purpose: writing it must
 * not render the workspace. It lives in memory only, never on disk. */
export interface SectionMemory {
  values: Map<string, unknown>;
  scroll: number;
}
export const newSectionMemory = (): SectionMemory => ({ values: new Map(), scroll: 0 });

/** Everything the administration workspace remembers between visits. The
 * workspace makes one per organization, account and role, and drops it whole:
 * signing out or switching workspace takes it along. */
export interface AdminMemory {
  overview: SectionMemory;
  people: SectionMemory;
  concerns: SectionMemory;
  tasks: SectionMemory;
  recaps: SectionMemory;
  review: SectionMemory;
  payroll: SectionMemory;
  evidence: SectionMemory;
  insights: InsightsMemory;
  /** Unsent decision notes. A link into EOD Review does not clear them. */
  notes: DecisionNotes;
  /** Which of its two pages People was on. */
  peopleView: "roster" | "concerns";
}
export const newAdminMemory = (): AdminMemory => ({
  overview: newSectionMemory(),
  people: newSectionMemory(),
  concerns: newSectionMemory(),
  tasks: newSectionMemory(),
  recaps: newSectionMemory(),
  review: newSectionMemory(),
  payroll: newSectionMemory(),
  evidence: newSectionMemory(),
  insights: newMemory(),
  notes: new Map(),
  peopleView: "roster",
});

/** Whether a link chose what the section shows. Such a visit starts fresh and
 * becomes what is remembered; the rail and the menus open a section as it was
 * left. Going back to the team list from Concerns is not a link. */
export function isLinked({ peopleView, ...focus }: AdminSectionFocus): boolean {
  return peopleView === "concerns" || Object.values(focus).some((value) => value !== undefined);
}

export function forget(...slots: SectionMemory[]) {
  for (const slot of slots) { slot.values.clear(); slot.scroll = 0; }
}

const VISITED = "visited";

/** One page's memory; a page mounted on its own, in a preview or a test, makes
 * its own. `returning` is true when there is an earlier visit to restore.
 * The app stays open for days, so dates left from an earlier day would hide
 * today's records: `newDay` drops them, and every other filter holds. */
export function useSection(memory?: SectionMemory, newDay?: (values: SectionMemory["values"]) => void) {
  const [own] = useState(newSectionMemory);
  const slot = memory ?? own;
  const [returning] = useState(() => {
    const visited = slot.values.get(VISITED);
    const today = todayIso();
    if (visited !== undefined && visited !== today) newDay?.(slot.values);
    slot.values.set(VISITED, today);
    return visited !== undefined;
  });
  return { slot, returning };
}

/** `useState` whose value waits in the section's memory while another page is
 * open. The setter writes at once, because the change that leaves a page can
 * unmount it before it renders again. */
export function useKept<T>(slot: SectionMemory, key: string, first: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    if (!slot.values.has(key)) slot.values.set(key, first instanceof Function ? first() : first);
    return slot.values.get(key) as T;
  });
  // A slow answer to a page that has gone must not write over the next one's.
  const live = useRef(false);
  useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const set = useCallback((next: SetStateAction<T>) => {
    if (!live.current) return;
    const value = next instanceof Function ? next(slot.values.get(key) as T) : next;
    slot.values.set(key, value);
    setValue(() => value);
  }, [key, slot]);
  return [value, set] as const;
}

/** The same for a ref: a box that waits in the section's memory. */
export function useKeptRef<T>(slot: SectionMemory, key: string, first: T): { current: T } {
  const [box] = useState(() => {
    if (!slot.values.has(key)) slot.values.set(key, { current: first });
    return slot.values.get(key) as { current: T };
  });
  return box;
}

/** The element that scrolls the page: the window frame's content when the app
 * draws its own title bar, the document otherwise. */
export function pageScroller(): HTMLElement {
  const shell = document.querySelector<HTMLElement>(".window-chrome-content");
  return shell && shell.scrollHeight > shell.clientHeight ? shell : document.documentElement;
}

const TOUCHES = ["wheel", "pointerdown", "touchstart", "keydown"] as const;

/** Starts a page at its top or where it was left, and notes the place on the
 * way out. The page may still be loading, so the place is held while it grows,
 * until the reader does anything. Render it before the page it keeps: React
 * then notes the place while that page is still on screen. */
export function KeepPlace({ slot, linked }: { slot: SectionMemory | null; linked: boolean }) {
  useLayoutEffect(() => {
    const place = linked || !slot ? 0 : slot.scroll;
    let holding = place > 0;
    const hold = () => {
      const box = pageScroller();
      if (holding && Math.abs(box.scrollTop - place) > 1) box.scrollTop = place;
    };
    const release = () => {
      holding = false;
      growth?.disconnect();
      for (const kind of TOUCHES) window.removeEventListener(kind, release, true);
    };
    const growth = holding && typeof ResizeObserver === "function" ? new ResizeObserver(hold) : null;
    pageScroller().scrollTop = 0;
    hold();
    const page = document.querySelector(".admin-page");
    if (page) growth?.observe(page);
    if (holding) for (const kind of TOUCHES) window.addEventListener(kind, release, { capture: true, passive: true });
    return () => {
      // Left before it had loaded far enough: the earlier place still stands.
      if (slot) slot.scroll = holding ? place : pageScroller().scrollTop;
      release();
    };
  }, [linked, slot]);
  return null;
}

/** Brings a remembered row into view inside its own list, without moving the page. */
export function revealRow(list: HTMLElement | null, selector = '[aria-pressed="true"]') {
  const row = list?.querySelector<HTMLElement>(selector);
  if (!list || !row) return;
  const box = list.getBoundingClientRect();
  const item = row.getBoundingClientRect();
  if (item.top < box.top) list.scrollTop -= box.top - item.top;
  else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
}

type RecordState = "here" | "gone" | "unknown";
/** A read that failed says nothing about the record; only a 404 does. */
export function recordState({ error, isFetchedAfterMount }: { error: unknown; isFetchedAfterMount: boolean }): RecordState {
  if ((error as { status?: unknown } | null)?.status === 404) return "gone";
  return isFetchedAfterMount && !error ? "here" : "unknown";
}

/** Closes a record reopened from memory when it no longer exists. Nobody asked
 * for it on this visit, so nothing is said. One the reader or a link asked for
 * still reports that it is missing. */
export function useCloseIfGone(returning: boolean, id: string | null, state: RecordState, close: () => void) {
  const remembered = useRef(returning ? id : null);
  useLayoutEffect(() => {
    if (remembered.current === null) return;
    if (id !== remembered.current || state === "here") { remembered.current = null; return; }
    if (state !== "gone") return;
    remembered.current = null;
    close();
  });
}
