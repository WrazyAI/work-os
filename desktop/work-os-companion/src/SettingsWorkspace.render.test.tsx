import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { SettingsContent } from "./SettingsContent";
import { SettingsSidebar } from "./SettingsSidebar";
import { SETTINGS_PAGES, type SettingsPageId } from "./settingsSections";
import type { PersonalSettingsProps } from "./PersonalSettings";

const noop = () => undefined;

function props(overrides: Partial<PersonalSettingsProps> = {}): PersonalSettingsProps {
  return {
    hasPersonalRecord: true,
    tourScope: "employee",
    onReplayTour: noop,
    onOpenProfile: noop,
    autoStart: false,
    onAutoStart: noop,
    soundFeedbackEnabled: false,
    onSoundFeedback: noop,
    onPreviewSoundFeedback: noop,
    voiceHotkeyEnabled: true,
    voiceHotkeyError: null,
    onVoiceHotkey: noop,
    recapVoice: "warm",
    onRecapVoice: noop,
    autoCheckUpdates: true,
    onAutoCheckUpdates: noop,
    updateDetail: "You're on the latest version.",
    updateStatus: "idle",
    installedVersion: "0.5.34",
    onCheckForUpdates: noop,
    onDownloadUpdate: noop,
    onInstallUpdate: noop,
    onOpenWhatsNew: noop,
    pageGuideAutoOpen: true,
    onPageGuideAutoOpen: noop,
    theme: "system",
    textSize: "small",
    mascotSize: "large",
    onTheme: noop,
    onTextSize: noop,
    onMascotSize: noop,
    queueCount: 0,
    queueAttentionCount: 0,
    sessionApiBase: "https://app.wrazyhq.com",
    agentAccessSurface: "employee",
    onSignOut: noop,
    memory: { facts: [], loading: false, error: null },
    onOpenMemory: noop,
    onRetryMemory: noop,
    onOpenDebugger: noop,
    onExportDiagnostics: noop,
    onResetOnboarding: noop,
    busy: false,
    ...overrides,
  };
}

function pages(hasPersonalRecord = true) {
  return SETTINGS_PAGES.filter((page) => !page.requiresPersonalRecord || hasPersonalRecord);
}

function renderSidebar({ active = "general" as SettingsPageId, hasPersonalRecord = true } = {}) {
  return renderToStaticMarkup(createElement(SettingsSidebar, {
    active,
    pages: pages(hasPersonalRecord),
    onSelect: noop,
    onBack: noop,
    hasPersonalRecord,
    displayName: "David Yeeboah",
    avatarUrl: null,
  }));
}

function renderContent({ active = "general" as SettingsPageId, overrides = {} as Partial<PersonalSettingsProps> } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(SettingsContent, {
    ...props(overrides),
    active,
    pages: pages(true),
  })));
}

describe("settings sidebar takeover", () => {
  it("offers no page without a control: Workday is gone and check-ins sit with notifications", () => {
    expect(SETTINGS_PAGES.map((page) => page.id)).not.toContain("workday");
    const profile = SETTINGS_PAGES.find((page) => page.id === "profile")!;
    expect(profile.keywords).toEqual(expect.arrayContaining(["workday", "check-ins"]));
  });

  it("renders the settings rail with Back to app, search, profile, and every category", () => {
    const markup = renderSidebar();
    expect(markup).toContain("Back to app");
    expect(markup).toContain("Find a setting");
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain("David Yeeboah");
    for (const label of ["Profile", "Session", "General", "Appearance", "Voice", "Otto memory", "Page guides", "Diagnostics", "Reset", "About"]) {
      expect(markup).toContain(`>${label}<`);
    }
    expect(markup).toContain('aria-current="page"');
    expect(markup).toContain('aria-label="Settings sections"');
  });

  it("hides record-dependent pages when the account has no personal workday", () => {
    const markup = renderSidebar({ hasPersonalRecord: false });
    expect(markup).not.toContain('data-settings-nav="profile"');
    expect(markup).not.toContain('data-settings-nav="otto"');
    expect(markup).not.toContain('data-settings-nav="reset"');
    for (const id of ["session", "general", "appearance", "voice", "guides", "diagnostics", "about"]) {
      expect(markup).toContain(`data-settings-nav="${id}"`);
    }
  });

  it("renders only the selected settings page in the stage", () => {
    const markup = renderContent();
    expect(markup).toContain("This device");
    expect(markup).toContain("Start with Windows");
    expect(markup).not.toContain("Reading &amp; display");
  });

  it("puts the employee token surface and its guide on Session", () => {
    const markup = renderContent({ active: "session" });
    expect(markup).toContain("Agent access");
    expect(markup).toContain("Scoped tokens");
    expect(markup).toContain("User API guide");
    expect(markup).toContain("https://app.wrazyhq.com/docs/agent-api/user");
    expect(markup).not.toContain("Admin tokens");
  });

  it("embeds the profile form on the Profile page instead of opening a modal", () => {
    const content = createElement("p", null, "INLINE-PROFILE-MARKER");
    const markup = renderContent({ active: "profile", overrides: { profileSettings: content } });
    expect(markup).toContain("INLINE-PROFILE-MARKER");
    expect(markup).not.toContain("Open profile settings");
  });

  it("titles the page once, with a decorative rosette beside it", () => {
    const markup = renderContent({ active: "appearance" });
    expect(markup.match(/<h2/g)).toHaveLength(1);
    expect(markup).toContain('id="settings-page-title"');
    expect(markup).toContain('<div class="settings-rosette" aria-hidden="true">');
    expect(markup).toContain("This device");
    expect(markup.match(/Theme, text size, and mascot size on this device\./g)).toHaveLength(1);
  });

  it("offers an employee no administration scope or page", () => {
    const markup = renderSidebar();
    expect(markup).not.toContain('aria-label="Settings scope"');
    for (const label of ["Workspace status", "Features", "People", "Holidays", "Members", "Teams", "Connections", "Blueprints", "Recap follows"]) {
      expect(markup).not.toContain(label);
    }
  });

  it("states the Nightly release channel on About", () => {
    const markup = renderContent({
      active: "about",
      overrides: { updateChannel: "nightly", installedVersion: "0.5.48" },
    });
    expect(markup).toContain("Release channel");
    expect(markup).toContain("Nightly");
    expect(markup).not.toContain("Stable weekly builds");
  });
});
