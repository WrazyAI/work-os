import { invoke, isTauri } from "@tauri-apps/api/core";

/* When the main window first appears.
 *
 * The window starts hidden because Windows caches the taskbar icon the first
 * time it shows, and the release channel that picks the icon lives in the local
 * vault. Waiting for the vault put the reveal, the workspace mount and the
 * splash exit into the same second, after the card entrance had already played
 * to a hidden window. A local copy of the channel lets the splash show first.
 *
 * The vault stays authoritative: a wrong copy is corrected when it opens, and a
 * missing one (first run after an install) keeps the reveal at the vault open.
 * The host's own timed fallback still covers a frontend that never gets here. */

type UpdateChannel = "stable" | "nightly";
const CHANNEL_MIRROR_KEY = "work-os.update-channel";

export function rememberedUpdateChannel(): UpdateChannel | null {
  try {
    const value = localStorage.getItem(CHANNEL_MIRROR_KEY);
    return value === "stable" || value === "nightly" ? value : null;
  } catch {
    return null;
  }
}

export function rememberUpdateChannel(channel: UpdateChannel): void {
  try {
    localStorage.setItem(CHANNEL_MIRROR_KEY, channel);
  } catch {
    // Without the copy the next launch reveals at the vault open, as before.
  }
}

let started = false;
let revealed = false;
export const mainWindowRevealed = () => revealed;

/** Runs once, from the splash's first commit. The deck holds its opening pose
 * until the window is on screen, so the entrance is seen from its first frame.
 * Nothing else waits: the vault and workspace keep loading throughout. */
export function revealSplashWindow(): void {
  if (started) return;
  started = true;
  const channel = isTauri() ? rememberedUpdateChannel() : null;
  if (!channel) return;
  const root = document.documentElement;
  root.dataset.bootReveal = "waiting";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    void invoke("set_update_channel_icon", { channel, reveal: true })
      .then(() => { revealed = true; }, () => undefined)
      .finally(() => { delete root.dataset.bootReveal; });
  }));
}
