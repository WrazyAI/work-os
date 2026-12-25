import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { AdminSettingsContent, adminSettingsPages, type AdminSettingsPageId } from "./AdminSettingsWorkspace";
import { BlueprintHelp, selectSettingsCardError, SettingsErrorNotices, type AdminSettingsCardId } from "./admin/SettingsPage";
import type { PersonalSettingsProps } from "./PersonalSettings";
import { NotificationProvider } from "./NotificationFlyouts";

const noop = () => undefined;

function props(overrides: Partial<PersonalSettingsProps> = {}): PersonalSettingsProps {
  return {
    hasPersonalRecord: true,
    tourScope: "admin",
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
    agentAccessSurface: "admin",
    adminAgentApiEnabled: true,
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

function render(active: AdminSettingsPageId, overrides: Partial<PersonalSettingsProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, createElement(NotificationProvider, null, createElement(AdminSettingsContent, {
      active,
      pages: adminSettingsPages(true, true),
      personalSettingsProps: props(overrides),
    }))),
  );
}

describe("administration settings takeover", () => {
  it("lists the shared personal pages, workspace settings, and recap follows", () => {
    const ids = adminSettingsPages(true, true).map((page) => page.id);
    expect(ids).toContain("profile");
    expect(ids).toContain("general");
    expect(ids).toContain("workspace-status");
    expect(ids).toContain("features");
    expect(ids).toContain("insights");
    expect(ids).toContain("connections");
    expect(ids).toContain("recap-follows");
    expect(ids).toContain("about");
  });

  it("renders the People card on its own settings page", () => {
    const markup = render("insights");
    expect(markup).toMatch(/id="settings-page-title"[^>]*>People</);
    expect(markup).toContain("Choose who counts in Insights");
    expect(markup).toContain("Who counts");
    expect(markup).toContain('data-active-card="insights"');
  });

  it("renders the workspace cards on Workspace settings", () => {
    const markup = render("workspace-status");
    expect(markup).toContain("Workspace status");
    expect(markup).toContain('data-active-card="status"');
    expect(markup).toContain("System health");
    // The page's title and description are printed once, in its header.
    expect(markup.match(/Whether the workspace database is up to date/g)).toHaveLength(1);
  });

  it("keeps Blueprints visible with an explanation of the starter and the missing authoring half", () => {
    const markup = render("blueprints");
    expect(markup).toContain("Reusable task templates");
    expect(markup).toContain('aria-label="What Blueprints are for"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain("Not built yet");

    const help = renderToStaticMarkup(createElement(BlueprintHelp, { open: true }));
    expect(help).toContain("What this is");
    expect(help).toContain("Client Onboarding");
    expect(help).toContain("5 phases and 9 tasks");
    expect(help).toContain("Not built yet");
    expect(help).toContain("read-only view");
  });

  it("renders the shared personal page on General", () => {
    const markup = render("general");
    expect(markup).toContain("This device");
    expect(markup).not.toContain("Workspace status");
  });

  it("puts the administrator token surface and its guide on Session", () => {
    const markup = render("session");
    expect(markup).toContain("Agent access");
    expect(markup).toContain("Admin tokens");
    expect(markup).toContain("Admin API guide");
    expect(markup).toContain("https://app.wrazyhq.com/docs/agent-api/admin");
    expect(markup).not.toContain("User API guide");
  });

  it("states that admin tokens are off when the workspace has not enabled the API", () => {
    const markup = render("session", { adminAgentApiEnabled: false });
    expect(markup).toContain("Admin agent access is off");
    expect(markup).toContain("Admin API guide");
    expect(markup).toContain("https://app.wrazyhq.com/docs/agent-api/admin");
    expect(markup).not.toContain("Manage tokens");
  });

  it("does not offer the retired Field mappings destination", () => {
    const ids = adminSettingsPages(true, true).map((page) => page.id);
    expect(ids).not.toContain("mappings");
    expect(render("workspace-status")).not.toContain("Field mappings");
  });

  it("shows only the failures owned by the settings card on screen", () => {
    const membersError = new Error("members failed");
    const connectionsError = new Error("connections failed");
    const errors = {
      status: [],
      features: [],
      insights: [],
      members: [membersError],
      teams: [],
      connections: [connectionsError],
      blueprints: [],
    };
    expect(selectSettingsCardError("members", errors)).toBe(membersError);
    expect(selectSettingsCardError("connections", errors)).toBe(connectionsError);
    expect(selectSettingsCardError("teams", errors)).toBeUndefined();
    expect(selectSettingsCardError(undefined, errors)).toBe(membersError);
    expect(selectSettingsCardError("mappings" as AdminSettingsCardId, errors)).toBe(membersError);
  });

  it("keeps consecutive Members mutation failures visible together", () => {
    const markup = renderToStaticMarkup(createElement(SettingsErrorNotices, {
      errors: [new Error("Role change failed"), new Error("Add member failed")],
    }));
    expect(markup).toContain("Role change failed");
    expect(markup).toContain("Add member failed");
  });
});
