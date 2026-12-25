import { useEffect, useMemo, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { ProfileSettings } from "./ProfileSettings";
import { profilePreviewData } from "./profilePreviewData";
import { SettingsContent } from "./SettingsContent";
import { SettingsSidebar } from "./SettingsSidebar";
import { useSettingsNavigation } from "./settingsNavigation";
import { applyAppearance, type ThemePreference } from "./appearance";
import type { UpdateChannel } from "./updater";
import { IconButton } from "./ui/Button";
import { PageFrame, PageHeader } from "./ui/PageFrame";

/** DEV-only review surface for the Settings sidebar takeover. The Work OS
 * sidebar is replaced by the Settings rail; the selected page renders in the
 * stage. Nothing here is shipped. */
export default function SettingsWorkspacePreview() {
  const [theme, setTheme] = useState<ThemePreference>("dark");
  const [updateChannel, setUpdateChannel] = useState<UpdateChannel>("stable");
  const [busy, setBusy] = useState(false);
  const nav = useSettingsNavigation(true, updateChannel === "nightly");
  const profileData = useMemo(() => profilePreviewData(), []);

  useEffect(() => {
    applyAppearance({ textSize: "small", mascotSize: "large", theme });
  }, [theme]);

  return <div className="workspace preview-workspace">
    <SettingsSidebar
      active={nav.active}
      pages={nav.pages}
      onSelect={(page) => nav.selectPage(page)}
      onBack={() => { window.location.href = "/?offline&guides=seen"; }}
      hasPersonalRecord
      displayName={profileData.profile.displayName}
      avatarUrl={profileData.profile.avatarUrl ?? null}
    />
    <PageFrame width="reading">
      <PageHeader title="Settings" titleHidden profile={{ name: "DY", onOpen: () => undefined }}>
        <span className="status-chip">Layout preview</span>
        <IconButton icon={theme === "dark" ? Sun : Moon} label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} />
      </PageHeader>
      <main className="page settings-page settings-workspace-page">
        <SettingsContent
          active={nav.active}
          pages={nav.pages}
          hasPersonalRecord
          adminOttoSettings={undefined}
          profileSettings={<ProfileSettings data={profileData} busy={false} onSave={async () => undefined} onNotify={() => undefined} />}
          tourScope="employee"
          onReplayTour={() => undefined}
          autoStart
          onAutoStart={() => undefined}
          soundFeedbackEnabled={false}
          onSoundFeedback={() => undefined}
          onPreviewSoundFeedback={() => undefined}
          voiceHotkeyEnabled
          voiceHotkeyError={null}
          onVoiceHotkey={() => undefined}
          recapVoice="warm"
          onRecapVoice={() => undefined}
          autoCheckUpdates
          onAutoCheckUpdates={() => undefined}
          updateChannel={updateChannel}
          onUpdateChannel={setUpdateChannel}
          updateDetail="Installed version 0.5.34 · up to date"
          updateStatus="idle"
          installedVersion="0.5.34"
          onCheckForUpdates={() => undefined}
          onDownloadUpdate={() => undefined}
          onInstallUpdate={() => undefined}
          onOpenWhatsNew={() => undefined}
          pageGuideAutoOpen
          onPageGuideAutoOpen={() => undefined}
          theme={theme}
          textSize="small"
          mascotSize="large"
          onTheme={(next) => setTheme(next)}
          onTextSize={() => undefined}
          onMascotSize={() => undefined}
          queueCount={0}
          queueAttentionCount={0}
          sessionApiBase="app.wrazyhq.com"
          agentAccessSurface="employee"
          onSignOut={() => undefined}
          memory={{ facts: [], factTotals: { confirmed: 3, candidate: 1 }, loading: false, error: null }}
          onOpenMemory={() => undefined}
          onRetryMemory={() => undefined}
          onOpenDebugger={() => undefined}
          onExportDiagnostics={() => undefined}
          onResetOnboarding={() => setBusy((value) => !value)}
          busy={busy}
        />
      </main>
    </PageFrame>
  </div>;
}
