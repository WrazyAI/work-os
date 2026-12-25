import { ALargeSmall, Monitor, Moon, Sun } from "lucide-react";
import { MascotMark } from "./chat/MascotMark";
import { MASCOT } from "./mascot";
import { Setting } from "./Setting";
import { SettingsChoice } from "./SettingsChoice";
import type { MascotSize, TextSize, ThemePreference } from "./appearance";

/** A page in miniature, printed in each theme's own paper and ink. */
function ThemePreview({ theme }: { theme: ThemePreference }) {
  return <span className="theme-preview" data-theme-preview={theme}><i /><i /><i /></span>;
}

/** The Appearance settings groups: theme, text size, and mascot size. Fully
 * controlled — the owner persists, applies, and restores on failure — so the
 * same component renders in Settings and the dev preview. */
export function AppearanceSettings({ theme, textSize, mascotSize, onTheme, onTextSize, onMascotSize }: {
  theme: ThemePreference;
  textSize: TextSize;
  mascotSize: MascotSize;
  onTheme: (value: ThemePreference) => void;
  onTextSize: (value: TextSize) => void;
  onMascotSize: (value: MascotSize) => void;
}) {
  return <>
    <section className="settings-group" aria-labelledby="settings-appearance-title">
      <header className="settings-group-head"><h3 id="settings-appearance-title">Theme</h3></header>
      <section className="settings-panel">
        <SettingsChoice<ThemePreference>
          label="Theme"
          value={theme}
          onChange={onTheme}
          options={[
            { value: "light", label: "Light", icon: <Sun aria-hidden="true" />, preview: <ThemePreview theme="light" /> },
            { value: "dark", label: "Dark", icon: <Moon aria-hidden="true" />, preview: <ThemePreview theme="dark" /> },
            { value: "system", label: "System", icon: <Monitor aria-hidden="true" />, preview: <ThemePreview theme="system" /> },
          ]}
        />
      </section>
    </section>
    <section className="settings-group" aria-labelledby="settings-display-title">
      <header className="settings-group-head"><h3 id="settings-display-title">Reading &amp; display</h3></header>
      <section className="settings-panel">
        <Setting title="Text size" icon={<ALargeSmall />} detail="Medium makes companion text 15% larger.">
          <SettingsChoice<TextSize>
            label="Text size"
            value={textSize}
            onChange={onTextSize}
            options={[{ value: "small", label: "Small" }, { value: "medium", label: "Medium" }]}
          />
        </Setting>
        <Setting title="Mascot size" icon={<span className="setting-mascot" data-size={mascotSize}><MascotMark pose={MASCOT.idlePose} /></span>} detail="Choose how much space Otto takes up across Work OS.">
          <SettingsChoice<MascotSize>
            label="Mascot size"
            value={mascotSize}
            onChange={onMascotSize}
            options={[{ value: "small", label: "Small" }, { value: "large", label: "Large" }]}
          />
        </Setting>
      </section>
    </section>
  </>;
}
