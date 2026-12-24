import { Bell, Cable, CalendarOff, Gauge, PlugZap, ShieldCheck, SlidersHorizontal, Users, UsersRound } from "lucide-react";
import SettingsPage, { type AdminSettingsCardId } from "./admin/SettingsPage";
import { HolidaysSettings } from "./admin/HolidaysSettings";
import { SettingsContent } from "./SettingsContent";
import { SettingsPageHead, SETTINGS_TITLE_ID, useSettingsPageTop } from "./SettingsPageHead";
import { SETTINGS_PAGES, type SettingsNavPage, type SettingsPageId } from "./settingsSections";
import type { PersonalSettingsProps } from "./PersonalSettings";

export type AdminSettingsPageId = SettingsPageId | "workspace-status" | "features" | "insights" | "holidays" | "members" | "teams" | "connections" | "blueprints" | "recap-follows";

const ADMIN_PAGES: SettingsNavPage<AdminSettingsPageId>[] = [
  { id: "workspace-status", label: "Workspace status", group: "Workspace", icon: ShieldCheck, description: "Schema readiness and the workspace database.", keywords: ["status", "schema", "database", "workspace"] },
  { id: "features", label: "Features", group: "Workspace", icon: SlidersHorizontal, description: "One switch per workspace capability; changes apply to every member.", keywords: ["features", "capabilities", "switches"] },
  { id: "insights", label: "People in Insights", group: "Workspace", icon: Gauge, description: "Choose who counts in Insights and its totals. Everyone stays in the roster.", keywords: ["insights", "exclude", "exclusions", "hidden", "test accounts", "analytics", "people"] },
  { id: "holidays", label: "Holidays", group: "Workspace", icon: CalendarOff, description: "Days off for everyone. Reminders and flags rest, and anyone can still clock in.", keywords: ["holidays", "days off", "closure", "calendar", "reminders", "flags", "late"] },
  { id: "members", label: "Members", group: "Workspace", icon: Users, description: "Who belongs to the workspace and the role each person can open.", keywords: ["members", "roles", "access", "people"] },
  { id: "teams", label: "Teams", group: "Workspace", icon: UsersRound, description: "Teams scope what managers can review and what planning groups.", keywords: ["teams", "managers", "groups"] },
  { id: "connections", label: "Connections", group: "Integrations", icon: Cable, description: "Provider connections and mapped evidence accounts.", keywords: ["connections", "providers", "github", "worktivity", "nifty"] },
  { id: "blueprints", label: "Blueprints", group: "Integrations", icon: PlugZap, description: "Reusable task templates the workspace can generate from.", keywords: ["blueprints", "templates", "tasks"] },
];

const ADMIN_CARD_BY_PAGE: Partial<Record<AdminSettingsPageId, AdminSettingsCardId>> = {
  "workspace-status": "status",
  features: "features",
  insights: "insights",
  members: "members",
  teams: "teams",
  connections: "connections",
  blueprints: "blueprints",
};

export const ADMIN_RECAP_PAGE: SettingsNavPage<AdminSettingsPageId> = {
  id: "recap-follows",
  label: "Recap follows",
  group: "Account",
  icon: Bell,
  description: "Choose which reviewed recaps alert you in the administration inbox.",
  keywords: ["recap", "alerts", "follows", "notifications", "inbox"],
};

export function adminSettingsPages(hasPersonalRecord: boolean, hasRecapSettings = false): SettingsNavPage<AdminSettingsPageId>[] {
  const personal = SETTINGS_PAGES.filter((page) => !page.requiresPersonalRecord || hasPersonalRecord);
  const about = personal.find((page) => page.id === "about");
  const data = personal.filter((page) => page.group === "Data & privacy");
  const beforeData = personal.filter((page) => page.id !== "about" && page.group !== "Data & privacy");
  const sessionIndex = beforeData.findIndex((page) => page.id === "session");
  const withRecap = hasRecapSettings
    ? [...beforeData.slice(0, sessionIndex + 1), ADMIN_RECAP_PAGE, ...beforeData.slice(sessionIndex + 1)]
    : beforeData;
  return [...withRecap, ...ADMIN_PAGES, ...data, ...(about ? [about] : [])];
}

/** The stage half of the administration settings takeover. Personal pages
 * render through the same SettingsContent as the employee workspace; each
 * workspace card is its own page under the same header. */
export function AdminSettingsContent({ active, pages, personalSettingsProps }: {
  active: AdminSettingsPageId;
  pages: SettingsNavPage<AdminSettingsPageId>[];
  personalSettingsProps: PersonalSettingsProps;
}) {
  const page = pages.find((entry) => entry.id === active) ?? pages[0];
  // Personal and workspace pages have different roots, so the header remounts.
  useSettingsPageTop(page?.id);
  if (!page) return null;
  const card = ADMIN_CARD_BY_PAGE[page.id];
  const followSettings = page.id === "recap-follows" ? personalSettingsProps.adminOttoSettings : null;

  const holidays = page.id === "holidays";

  if (card || followSettings || holidays) {
    return <section className="settings-content-page admin-settings-content" aria-labelledby={SETTINGS_TITLE_ID}>
      <SettingsPageHead page={page} />
      <div className={`settings-content-body${card || holidays ? " admin-settings-body" : ""}`}>
        {card ? <SettingsPage personalSettings={undefined} activeCard={card} /> : holidays ? <HolidaysSettings /> : followSettings}
      </div>
    </section>;
  }

  return <SettingsContent
    {...personalSettingsProps}
    active={page.id as SettingsPageId}
    pages={SETTINGS_PAGES.filter((entry) => pages.some((allowed) => allowed.id === entry.id))}
  />;
}
