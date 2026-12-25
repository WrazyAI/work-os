import type { ReactNode } from "react";
import { Activity, AudioLines, BookOpen, Bot, Bug, CalendarDays, ChevronRight, Download, Info, KeyRound, Layers, Mic, Palette, Power, RefreshCw, RotateCcw, SlidersHorizontal, UserRound, Volume2 } from "lucide-react";
import { GUIDES_PAUSED } from "./guideState";
import { SessionSettings } from "./SessionSettings";
import { AppearanceSettings } from "./AppearanceSettings";
import { MemorySummary } from "./MemorySettings";
import { Setting } from "./Setting";
import { SettingsChoice } from "./SettingsChoice";
import { SettingsConfirmAction } from "./SettingsConfirmAction";
import { VoicePicker } from "./VoicePicker";
import { SettingsSwitch } from "./SettingsSwitch";
import { SuggestionReview } from "./SuggestionReview";
import { UPDATE_CHECK_CADENCE_COPY, type UpdateChannel } from "./updater";
import type { PersonalSettingsProps } from "./PersonalSettings";

/** One page in the settings workspace. `blocks` are the existing settings
 * groups rendered inside that page, in order. */
export type SettingsPageId = "profile" | "workday" | "session" | "general" | "appearance" | "voice" | "otto" | "guides" | "diagnostics" | "reset" | "about";
export type SettingsBlockId = SettingsPageId | "recap" | "memory";

export type SettingsNavPage<T extends string = string> = {
  id: T;
  label: string;
  group: string;
  icon: typeof UserRound;
  description: string;
  keywords: string[];
  requiresPersonalRecord?: boolean;
  /** Troubleshooting tools: administrators, and anyone on a Nightly build. */
  requiresDiagnostics?: boolean;
};

export type SettingsPageMeta = SettingsNavPage<SettingsPageId> & {
  blocks: SettingsBlockId[];
};

export const SETTINGS_PAGES: SettingsPageMeta[] = [
  {
    id: "profile", label: "Profile", group: "Account", icon: UserRound,
    description: "Identity, schedule, privacy, notifications, and your work profile.",
    keywords: ["name", "photo", "email", "timezone", "language", "time format", "schedule", "working days", "breaks", "privacy", "notifications", "work profile"],
    requiresPersonalRecord: true, blocks: ["profile"],
  },
  {
    id: "workday", label: "Workday", group: "Account", icon: CalendarDays,
    description: "What Work OS records about your workday.",
    keywords: ["check-ins", "check ins", "evidence", "attendance", "workday"],
    requiresPersonalRecord: true, blocks: ["workday"],
  },
  {
    id: "session", label: "Session", group: "Account", icon: KeyRound,
    description: "Your signed-in account and updates waiting to sync.",
    keywords: ["sign out", "account", "offline", "queue", "sync", "session", "agent access", "tokens", "api"],
    blocks: ["session"],
  },
  {
    id: "general", label: "General", group: "App", icon: SlidersHorizontal,
    description: "Startup, sound, voice input, and updates on this device.",
    keywords: ["start with windows", "startup", "sound", "audio", "feedback", "tone", "hold to talk", "shortcut", "updates", "automatic", "version", "channel", "nightly", "stable"],
    blocks: ["general"],
  },
  {
    id: "appearance", label: "Appearance", group: "App", icon: Palette,
    description: "Theme, text size, and mascot size on this device.",
    keywords: ["theme", "dark", "light", "system", "text size", "mascot", "appearance"],
    blocks: ["appearance"],
  },
  {
    id: "voice", label: "Voice", group: "App", icon: AudioLines,
    description: "How recaps are read to you on this device.",
    keywords: ["voice", "recap", "audio", "read", "warm", "calm", "bright", "deep"],
    blocks: ["voice"],
  },
  {
    id: "otto", label: "Otto memory", group: "App", icon: Bot,
    description: "What Otto remembers and the suggestions waiting for review.",
    keywords: ["memory", "remember", "suggestions", "review", "forget", "otto"],
    requiresPersonalRecord: true, blocks: ["memory"],
  },
  {
    id: "guides", label: "Page guides", group: "App", icon: BookOpen,
    description: "Page guides and the full workspace tour.",
    keywords: ["guides", "tour", "walkthrough", "onboarding"],
    blocks: ["guides"],
  },
  {
    id: "diagnostics", label: "Diagnostics", group: "Data & privacy", icon: Activity,
    description: "Troubleshooting tools and a report to share with support.",
    keywords: ["debugger", "diagnostics", "export", "logs", "redacted", "support"],
    requiresDiagnostics: true, blocks: ["diagnostics"],
  },
  {
    id: "reset", label: "Reset", group: "Data & privacy", icon: RotateCcw,
    description: "Clear your personal setup and return to onboarding.",
    keywords: ["reset", "onboarding", "restart", "clear"],
    requiresPersonalRecord: true, blocks: ["reset"],
  },
  {
    id: "about", label: "About", group: "", icon: Info,
    description: "The installed build, updates, and what's new.",
    keywords: ["about", "version", "what's new", "release", "channel", "nightly", "stable"],
    blocks: ["about"],
  },
];

/** The flat order retained by the embedded administration settings page. */
export const FLAT_SETTINGS_BLOCKS: SettingsBlockId[] = [
  "profile", "general", "recap", "voice", "guides", "appearance", "workday", "session", "memory", "diagnostics", "reset",
];

export function SettingsBlock({ block, ...props }: { block: SettingsBlockId } & PersonalSettingsProps): ReactNode {
  switch (block) {
    case "profile":
      if (!props.hasPersonalRecord) return null;
      if (props.profileSettings) return props.profileSettings;
      return <section className="settings-group" aria-labelledby="settings-profile-title">
        <header className="settings-group-head"><h3 id="settings-profile-title">Profile settings</h3></header>
        <section className="settings-panel">
          <Setting title="Workspace settings" detail="Name, photo, workday preferences, notifications, privacy, and work profile.">
            <button type="button" className="quiet-action" onClick={props.onOpenProfile}>Open profile settings <ChevronRight size={14} /></button>
          </Setting>
        </section>
      </section>;

    case "general":
      return <><section className="settings-group" aria-labelledby="settings-device-title">
        <header className="settings-group-head"><h3 id="settings-device-title">This device</h3></header>
        <section className="settings-panel">
          <Setting title="Start with Windows" icon={<Power />} detail="Open quietly in the tray after sign-in">
            <SettingsSwitch label="Start with Windows" checked={props.autoStart} onChange={props.onAutoStart} />
          </Setting>
          <Setting title="Sound feedback" icon={<Volume2 />} detail="Play a quiet tone after confirmed tasks and approvals, and when a new assistant reply arrives.">
            <span className="setting-controls">
              <SettingsSwitch label="Sound feedback" checked={props.soundFeedbackEnabled} onChange={props.onSoundFeedback} />
              <button type="button" className="quiet-action" aria-label="Preview sound feedback" disabled={!props.soundFeedbackEnabled} onClick={props.onPreviewSoundFeedback}>Preview</button>
            </span>
          </Setting>
          <Setting title="Hold-to-talk (Ctrl + M)" icon={<Mic />} detail={props.voiceHotkeyError ?? "Hold Ctrl + M anywhere to record a voice update. Release to transcribe it."}>
            <SettingsSwitch label="Hold-to-talk (Ctrl + M)" checked={props.voiceHotkeyEnabled} onChange={props.onVoiceHotkey} />
          </Setting>
        </section>
      </section>
      <section className="settings-group" aria-labelledby="settings-updates-title">
        <header className="settings-group-head"><h3 id="settings-updates-title">Updates</h3></header>
        <section className="settings-panel">
          <Setting title="Automatic update checks" icon={<RefreshCw />} detail={`Check on launch and ${UPDATE_CHECK_CADENCE_COPY}, download new builds quietly, and tell you when one is ready.`}>
            <SettingsSwitch label="Automatic update checks" checked={props.autoCheckUpdates} onChange={props.onAutoCheckUpdates} />
          </Setting>
          <Setting
            title="Release channel"
            icon={<Layers />}
            detail={(props.updateChannel ?? "stable") === "nightly"
              ? "Nightly receives frequent developer builds (Windows-first) before weekly Friday Stable promotion."
              : "Stable receives weekly tested builds for Windows and macOS."}
          >
            <SettingsChoice<UpdateChannel>
              label="Release channel"
              value={props.updateChannel ?? "stable"}
              disabled={props.updateStatus === "downloading" || props.updateStatus === "installing"}
              onChange={(value) => props.onUpdateChannel?.(value)}
              options={[
                { value: "stable", label: "Stable", accessibleLabel: "Stable weekly builds" },
                { value: "nightly", label: "Nightly", accessibleLabel: "Nightly developer builds" },
              ]}
            />
          </Setting>
          <Setting title="Desktop updates" icon={<Download />} detail={props.updateDetail}>
            <span className="setting-controls">
              {props.updateStatus === "idle" && <button type="button" className="quiet-action" onClick={props.onCheckForUpdates}>Check</button>}
              {(props.updateStatus === "available" || props.updateStatus === "failed") && <button type="button" className="quiet-action" onClick={props.onDownloadUpdate}>{props.updateStatus === "failed" ? "Retry" : "Download"}</button>}
              {props.updateStatus === "downloaded" && <button type="button" className="quiet-action" onClick={props.onInstallUpdate}>Install</button>}
              {props.updateStatus === "checking" && <span className="status-chip">Checking</span>}
              {props.updateStatus === "downloading" && <span className="status-chip">Downloading</span>}
              {props.updateStatus === "installing" && <span className="status-chip">Installing</span>}
              {props.installedVersion && <button type="button" className="quiet-action" onClick={() => props.onOpenWhatsNew(props.installedVersion!)}>What's new</button>}
            </span>
          </Setting>
        </section>
      </section></>;

    case "recap":
      return props.adminOttoSettings ?? null;

    case "voice":
      return <section className="settings-group" aria-labelledby="settings-voice-title">
        <header className="settings-group-head"><h3 id="settings-voice-title">Otto's voice</h3></header>
        <div className="settings-voice">
          <VoicePicker value={props.recapVoice} onChange={props.onRecapVoice} />
        </div>
      </section>;

    case "guides":
      return <section className="settings-group" aria-labelledby="settings-guides-title">
        <header className="settings-group-head"><h3 id="settings-guides-title">Getting started</h3></header>
        <section className="settings-panel">
          <Setting title="Show page guides automatically" detail={GUIDES_PAUSED
            ? "Guides are being updated for the new design, so none open by themselves for now. Your choice here is kept. Open any page's guide from the ? in the header."
            : "Each page's guide opens once the first time you visit it. Open any page's guide again from the ? in the header."}>
            <SettingsSwitch label="Show page guides automatically" checked={props.pageGuideAutoOpen} onChange={props.onPageGuideAutoOpen} />
          </Setting>
          <Setting title="Walk through the workspace again" detail={props.tourScope === "admin"
            ? "Plays every section's film in order — the same pass the administration guides offer. It moves the workspace to each section as it goes, and leaves you on the last one."
            : "Plays every page's film in order — the same pass a new workspace starts with. It moves the app to each page as it goes, and leaves you on the last one."}>
            <button type="button" className="quiet-action" onClick={props.onReplayTour}>Replay the full tour</button>
          </Setting>
        </section>
      </section>;

    case "appearance":
      return <AppearanceSettings
        theme={props.theme}
        textSize={props.textSize}
        mascotSize={props.mascotSize}
        onTheme={props.onTheme}
        onTextSize={props.onTextSize}
        onMascotSize={props.onMascotSize}
      />;

    case "workday":
      if (!props.hasPersonalRecord) return null;
      return <section className="settings-group" aria-labelledby="settings-workday-title">
        <header className="settings-group-head"><h3 id="settings-workday-title">Daily routine</h3></header>
        <section className="settings-panel">
          <Setting title="Scheduled check-ins" detail="Check-ins appear with Otto when they're due. Snooze them from the floating companion."><span className="status-chip">Avatar</span></Setting>
          <Setting title="Evidence" detail="Output evidence is temporarily hidden while the surface is being prepared."><span className="status-chip">Hidden</span></Setting>
        </section>
      </section>;

    case "session":
      return <SessionSettings
        queueCount={props.queueCount}
        queueAttentionCount={props.queueAttentionCount}
        sessionApiBase={props.sessionApiBase}
        busy={props.busy}
        onSignOut={props.onSignOut}
        agentAccessSurface={props.agentAccessSurface}
        adminAgentApiEnabled={props.adminAgentApiEnabled}
        onManageAgentAccess={props.onManageAgentAccess ?? (() => undefined)}
      />;

    case "memory":
      if (!props.hasPersonalRecord) return null;
      return <>
        <MemorySummary
          facts={props.memory.facts}
          factTotals={props.memory.factTotals}
          loading={props.memory.loading}
          error={props.memory.error}
          onOpen={props.onOpenMemory}
          onRetry={props.onRetryMemory}
        />
        <SuggestionReview />
      </>;

    case "diagnostics":
      return <section className="settings-group" aria-labelledby="settings-diagnostics-title">
        <header className="settings-group-head"><h3 id="settings-diagnostics-title">Troubleshooting</h3></header>
        <section className="settings-panel">
          <Setting title="Diagnostics window" detail="Open the troubleshooting tools. Ctrl+Shift+D"><button type="button" className="quiet-action" onClick={props.onOpenDebugger}><Bug size={15} /> Open</button></Setting>
          <Setting title="Export diagnostics" detail="Save a ZIP of recent app events with private details removed. Access tokens and the text of waiting updates are left out."><button type="button" className="quiet-action" onClick={props.onExportDiagnostics}>Export</button></Setting>
        </section>
      </section>;

    case "reset":
      if (!props.hasPersonalRecord) return null;
      return <section className="settings-group danger" aria-labelledby="settings-danger-title">
        <header className="settings-group-head"><h3 id="settings-danger-title">Personal setup</h3></header>
        <section className="settings-panel">
          <Setting title="Restart onboarding" detail="Clear your personal setup answers and return to onboarding."><SettingsConfirmAction
            disabled={props.busy}
            title="Restart onboarding?"
            detail="Your personal setup answers will be cleared. Your role, team, manager, official schedule, and consent history will remain intact."
            confirmLabel="Restart onboarding"
            onConfirm={props.onResetOnboarding}
          ><RotateCcw size={15} /> Reset</SettingsConfirmAction></Setting>
        </section>
      </section>;

    case "about":
      return <section className="settings-group" aria-labelledby="settings-about-title">
        <header className="settings-group-head"><h3 id="settings-about-title">Work OS</h3></header>
        <section className="settings-panel">
          <Setting title="Installed version" detail="The build running on this device."><span className="status-chip">{props.installedVersion ?? "Unavailable"}</span></Setting>
          <Setting
            title="Release channel"
            detail={(props.updateChannel ?? "stable") === "nightly"
              ? "Nightly developer builds arrive before weekly Stable promotion."
              : "Stable receives weekly tested builds for Windows and macOS."}
          >
            <span className="status-chip">{props.updateChannel === "nightly" ? "Nightly" : "Stable"}</span>
          </Setting>
          <Setting title="What's new" detail="Read the release notes for the installed build."><button type="button" className="quiet-action" disabled={!props.installedVersion} onClick={() => { if (props.installedVersion) props.onOpenWhatsNew(props.installedVersion); }}>Open</button></Setting>
        </section>
      </section>;
  }
}

