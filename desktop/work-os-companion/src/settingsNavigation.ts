import { useEffect, useMemo, useRef, useState } from "react";
import { SETTINGS_PAGES, type SettingsNavPage, type SettingsPageId } from "./settingsSections";

const STORAGE_KEY = "work-os.settings-page";

/** Personal pages change one account or device; workspace pages change it for
 * every member. The group is the one source for that distinction. */
export type SettingsScope = "personal" | "workspace";

const WORKSPACE_GROUPS = new Set(["Workspace", "Integrations"]);
const DEVICE_PAGES = new Set(["general", "appearance", "voice", "guides", "about"]);

export function settingsScope(page: Pick<SettingsNavPage, "group">): SettingsScope {
  return WORKSPACE_GROUPS.has(page.group) ? "workspace" : "personal";
}

/** The small label above a page title: whom or what its changes reach. */
export function settingsScopeLabel(page: Pick<SettingsNavPage, "group" | "id">): string {
  if (settingsScope(page) === "workspace") return "Workspace settings";
  return DEVICE_PAGES.has(page.id) ? "This device" : "Personal settings";
}

/** About belongs to no group in the shared list; the index files it with App. */
export function settingsNavGroup(page: Pick<SettingsNavPage, "group">): string {
  return page.group || "App";
}

function storedPage(): SettingsPageId | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return SETTINGS_PAGES.some((page) => page.id === value) ? value as SettingsPageId : null;
  } catch {
    return null;
  }
}

/** Matches from the start of any word, so “members” never finds “remembers”. */
function hasWord(text: string, query: string): boolean {
  for (let at = text.indexOf(query); at !== -1; at = text.indexOf(query, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1]!)) return true;
  }
  return false;
}

/** Lower is better; null does not match. A page's own name always beats a page
 * that only mentions the word, so “Voice” opens Voice before General. */
function matchRank(page: SettingsNavPage, query: string): number | null {
  const label = page.label.toLowerCase();
  if (label === query) return 0;
  if (label.startsWith(query)) return 1;
  if (hasWord(label, query)) return 2;
  const keywords = page.keywords.map((keyword) => keyword.toLowerCase());
  if (keywords.includes(query)) return 3;
  const group = settingsNavGroup(page).toLowerCase();
  if (keywords.some((keyword) => hasWord(keyword, query)) || hasWord(group, query)) return 4;
  const description = page.description.toLowerCase();
  if (hasWord(description, query)) return 5;
  // Words may be spread across the title, keywords, and description.
  const words = query.split(/\s+/);
  const everything = [label, group, description, ...keywords].join(" ");
  return words.length > 1 && words.every((word) => hasWord(everything, word)) ? 6 : null;
}

/** Every page that matches, best first. An empty query keeps the given order. */
export function filterSettingsPages<T extends SettingsNavPage>(pages: T[], query: string): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return pages;
  return pages
    .map((page, index) => ({ page, index, rank: matchRank(page, normalized) }))
    .filter((entry): entry is { page: T; index: number; rank: number } => entry.rank !== null)
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.page);
}

/** Shared state for the Settings index and the Settings content pane. The
 * index replaces the Work OS sidebar while Settings is on screen, so both
 * siblings need the same active page and record-dependent page list. */
export function useSettingsNavigation(hasPersonalRecord: boolean, showDiagnostics: boolean) {
  const pages = useMemo(
    () => SETTINGS_PAGES.filter((page) => (!page.requiresPersonalRecord || hasPersonalRecord) && (!page.requiresDiagnostics || showDiagnostics)),
    [hasPersonalRecord, showDiagnostics],
  );
  const [requested, setRequested] = useState<SettingsPageId>(() => storedPage() ?? "general");
  const active = pages.some((page) => page.id === requested) ? requested : pages[0]?.id ?? "general";

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, active); } catch { /* best effort */ }
  }, [active]);

  return { active, pages, selectPage: setRequested };
}

/** Remembers the last page opened in each scope, so switching between
 * Personal and Workspace returns to where the administrator left off. */
export function useSettingsScopeMemory<T extends string>(pages: SettingsNavPage<T>[], active: T) {
  const remembered = useRef<Partial<Record<SettingsScope, T>>>({});
  const activePage = pages.find((page) => page.id === active);
  const scope: SettingsScope = activePage ? settingsScope(activePage) : "personal";
  useEffect(() => { remembered.current[scope] = active; }, [active, scope]);

  const pageForScope = (next: SettingsScope): T | null => {
    const inScope = pages.filter((page) => settingsScope(page) === next);
    const last = remembered.current[next];
    return (inScope.find((page) => page.id === last)
      ?? inScope.find((page) => page.id === "general")
      ?? inScope[0])?.id ?? null;
  };
  return { scope, pageForScope };
}
