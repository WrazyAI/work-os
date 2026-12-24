import { describe, expect, it } from "vitest";
import { adminSettingsPages } from "./AdminSettingsWorkspace";
import { filterSettingsPages, settingsScope, settingsScopeLabel } from "./settingsNavigation";
import { SETTINGS_PAGES } from "./settingsSections";

const ids = (query: string, pages = SETTINGS_PAGES as { id: string }[]) => filterSettingsPages(pages as typeof SETTINGS_PAGES, query).map((page) => page.id as string);

describe("finding a setting", () => {
  it("puts a page's own name ahead of a page that only mentions the word", () => {
    // General describes “voice input” and comes first in the index; the bug
    // was that searching for Voice opened General.
    expect(ids("voice")[0]).toBe("voice");
    expect(ids("Voice ")[0]).toBe("voice");
    expect(ids("voice")).toContain("general");
    for (const page of SETTINGS_PAGES) expect(ids(page.label)[0]).toBe(page.id);
  });

  it("matches partial names, keywords, categories, and descriptions", () => {
    expect(ids("appear")[0]).toBe("appearance");
    expect(ids("dark")).toEqual(["appearance"]);
    expect(ids("tokens")).toContain("session");
    expect(ids("data & privacy")).toEqual(expect.arrayContaining(["diagnostics", "reset"]));
    expect(ids("redacted")).toEqual(["diagnostics"]);
    expect(ids("size mascot")).toContain("appearance");
  });

  it("keeps index order for an empty query and returns nothing for no match", () => {
    expect(ids("   ")).toEqual(SETTINGS_PAGES.map((page) => page.id));
    expect(ids("zzzz")).toEqual([]);
  });

  it("searches both scopes for an administrator and only allowed pages otherwise", () => {
    const admin = adminSettingsPages(true, true);
    expect(ids("members", admin)[0]).toBe("members");
    expect(ids("voice", admin)[0]).toBe("voice");
    expect(ids("members")).toEqual([]);
    expect(ids("profile", adminSettingsPages(false, true))).not.toContain("profile");
  });
});

describe("settings scope", () => {
  it("files recap follows under Personal and every workspace-wide page under Workspace", () => {
    const pages = adminSettingsPages(true, true);
    expect(pages).toHaveLength(20);
    const workspace = pages.filter((page) => settingsScope(page) === "workspace").map((page) => page.id);
    expect(workspace).toEqual(["workspace-status", "features", "insights", "holidays", "members", "teams", "connections", "blueprints"]);
    expect(settingsScope(pages.find((page) => page.id === "recap-follows")!)).toBe("personal");
    expect(settingsScopeLabel(pages.find((page) => page.id === "members")!)).toBe("Workspace settings");
    expect(settingsScopeLabel(pages.find((page) => page.id === "appearance")!)).toBe("This device");
    expect(settingsScopeLabel(pages.find((page) => page.id === "profile")!)).toBe("Personal settings");
  });
});
