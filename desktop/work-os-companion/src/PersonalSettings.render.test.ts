import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { PersonalSettings, type PersonalSettingsProps } from "./PersonalSettings";
import { MASCOT } from "./mascot";

const noop = () => undefined;

/** The full personal-settings surface as the app supplies it for a mapped
 * account: every group present, nothing busy. */
function props(overrides: Partial<PersonalSettingsProps> = {}): PersonalSettingsProps {
  return {
    hasPersonalRecord: true,
    tourScope: "employee",
    onReplayTour: noop,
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
    installedVersion: "0.4.60",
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

function render(overrides: Partial<PersonalSettingsProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, createElement(PersonalSettings, props(overrides))),
  );
}

describe("personal settings", () => {
  it("carries every personal group in the employee order", () => {
    const markup = render({ profileSettings: createElement("p", null, "Profile form") });
    // The groups read in one order on every surface that renders them.
    const order = [
      "Profile form",
      "This device",
      "Updates",
      "Getting started",
      "Theme",
      "Reading &amp; display",
      "Sync &amp; session",
      `What ${MASCOT.name} remembers`,
      "Suggestions waiting for review",
      "Troubleshooting",
      "Personal setup",
    ];
    let previous = -1;
    for (const heading of order) {
      const at = markup.indexOf(heading);
      expect(at, heading).toBeGreaterThan(previous);
      previous = at;
    }
    // The rows the groups own.
    expect(markup).toContain("Start with Windows");
    expect(markup).toContain("Hold-to-talk (Ctrl + M)");
    expect(markup).toContain("Automatic update checks");
    expect(markup).toContain("Release channel");
    expect(markup).toContain("Stable");
    expect(markup).toContain("Nightly");
    expect(markup).toContain("Desktop updates");
    expect(markup).toContain("Show page guides automatically");
    expect(markup).toContain("Replay the full tour");
    expect(markup).toContain("Offline updates");
    expect(markup).toContain("Account session");
    expect(markup).toContain("Sign out");
    expect(markup).toContain("Diagnostics window");
    expect(markup).toContain("Export diagnostics");
    expect(markup).toContain("Restart onboarding");
  });

  it("keeps the record-dependent groups for accounts with a personal workday, and drops them without one", () => {
    const withRecord = render({ hasPersonalRecord: true, profileSettings: createElement("p", null, "Profile form") });
    for (const heading of ["Profile form", `What ${MASCOT.name} remembers`, "Suggestions waiting for review", "Personal setup"]) {
      expect(withRecord, heading).toContain(heading);
    }
    const withoutRecord = render({ hasPersonalRecord: false, profileSettings: createElement("p", null, "Profile form") });
    for (const heading of ["Profile form", `What ${MASCOT.name} remembers`, "Suggestions waiting for review", "Personal setup"]) {
      expect(withoutRecord, heading).not.toContain(heading);
    }
    // The device-level half never depends on the record.
    for (const heading of ["This device", "Getting started", "Reading &amp; display", "Sync &amp; session", "Troubleshooting"]) {
      expect(withoutRecord, heading).toContain(heading);
    }
  });

  it("names the tour the surface will actually replay", () => {
    expect(render({ tourScope: "employee" })).toContain("the same pass a new workspace starts with");
    expect(render({ tourScope: "admin" })).toContain("the same pass the administration guides offer");
  });

  it("renders the update row's real controls per state", () => {
    const idle = render({ updateStatus: "idle" });
    expect(idle).toContain("><span>Check</span></button>");
    const available = render({ updateStatus: "available" });
    expect(available).toContain("><span>Download</span></button>");
    const failed = render({ updateStatus: "failed" });
    expect(failed).toContain("><span>Retry</span></button>");
    const downloaded = render({ updateStatus: "downloaded" });
    expect(downloaded).toContain("><span>Install</span></button>");
    expect(downloaded).toContain("What&#x27;s new");
    const downloading = render({ updateStatus: "downloading" });
    expect(downloading).toContain("Downloading");
    expect(downloading).not.toContain("><span>Download</span></button>");
    expect(downloading).toMatch(/aria-label="Release channel"[\s\S]*data-value="nightly"[^>]*disabled/);
    const installing = render({ updateStatus: "installing" });
    expect(installing).toMatch(/aria-label="Release channel"[\s\S]*data-value="nightly"[^>]*disabled/);
  });

  it("keeps every group's content in the content column", () => {
    // The settings group is a two-column grid: the heading in the label
    // column, the group's own content in the content column. A group that
    // puts two children straight into that grid has its second child pushed
    // into the label column and the third stranded in an empty one, so the
    // content of every group is exactly one grid child.
    const markup = render();
    const groups = markup.split('<section class="settings-group"').slice(1);
    expect(groups.length).toBeGreaterThan(4);
    for (const group of groups) {
      // The head and the content are the group's two children.
      expect(group.startsWith(' aria-labelledby=')).toBe(true);
      const body = group.slice(group.indexOf("</header>") + "</header>".length);
      const head = group.slice(0, group.indexOf("</header>"));
      // One content child, and it is a container rather than a bare note or
      // a bare list, so nothing lands in the label column by accident.
      expect(head).not.toContain("settings-group-note");
      expect(body.startsWith('<div class="settings-voice">') || body.startsWith('<section class="settings-panel">')).toBe(true);
    }
  });

  it("keeps the four voices and their playback status in one content column", () => {
    // The picker and its failure message travel together, so neither can be
    // split off into the label column on its own.
    const markup = render();
    const voice = markup.slice(markup.indexOf('aria-labelledby="settings-voice-title"'));
    const group = voice.slice(0, voice.indexOf("</section>"));
    expect(group).toContain('<div class="settings-voice">');
    expect(group.indexOf('class="voice-picker"')).toBeGreaterThan(group.indexOf("</header>"));
    expect(group.indexOf("voice-picker-error")).toBeGreaterThan(group.indexOf('class="voice-picker"'));
    expect(group.match(/class="voice-picker-row/g)).toHaveLength(4);
  });
});
