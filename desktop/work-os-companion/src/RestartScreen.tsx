import { useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import AppMenuBar from "./AppMenuBar";
import { diagnostics, openLogsDir } from "./diagnostics";
import { isMacOS, isWindows } from "./platform";
import { StopScreen } from "./StopScreen";

/** Each engine words a script that never arrived differently. */
const MISSING_CODE = /dynamically imported module|importing a module script failed|unable to preload/i;

export function crashNote(error: Error): string {
  return MISSING_CODE.test(error.message)
    ? "Part of the app didn’t load, so this window can’t continue. Anything you already saved is safe."
    : "Something went wrong and this window can’t continue. Anything you already saved is safe.";
}

function quit() {
  if (isTauri()) void invoke("quit_app").catch((value) => diagnostics.error("app.crash.quit_failed", String(value)));
}

/** What the main window shows after a crash. The crash took the app's own title
 * bar with it, and Windows has no other, so this screen brings one back. */
export default function RestartScreen({ error }: { error: Error }) {
  const [restarting, setRestarting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [copied, setCopied] = useState<"copied" | "failed" | null>(null);
  const detail = error.message || "An unexpected application error occurred.";

  async function restart() {
    setRestarting(true);
    setStuck(false);
    try {
      if (isTauri()) await relaunch();
      else window.location.reload();
    } catch (value) {
      diagnostics.error("app.crash.restart_failed", value instanceof Error ? value.message : String(value));
      setStuck(true);
      setRestarting(false);
    }
  }

  const screen = <StopScreen
    title="Work OS needs a restart"
    note={crashNote(error)}
    hint={stuck ? "Work OS couldn’t restart itself. Quit it, then open it again." : undefined}
    actions={<>
      <button type="button" className="stop-primary" disabled={restarting} onClick={() => void restart()}>{restarting ? "Restarting…" : "Restart Work OS"}</button>
      {stuck && <button type="button" onClick={quit}>Quit Work OS</button>}
    </>}
  >
    <details className="stop-details">
      <summary>What went wrong</summary>
      <pre tabIndex={0} aria-label="Error message">{detail}</pre>
      <div>
        <button type="button" onClick={() => {
          void navigator.clipboard.writeText(detail).then(() => setCopied("copied"), () => setCopied("failed"));
        }}>Copy message</button>
        {isTauri() && <button type="button" onClick={() => void openLogsDir().catch((value) => diagnostics.warn("app.crash.logs_failed", String(value)))}>Open logs folder</button>}
        <span role="status">{copied === "copied" ? "Copied" : copied === "failed" ? "Couldn’t copy. Select the text instead." : ""}</span>
      </div>
    </details>
  </StopScreen>;

  const ownTitleBar = (isTauri() && (isWindows() || isMacOS()))
    || (import.meta.env.DEV && new URLSearchParams(window.location.search).has("window-chrome"));
  return ownTitleBar
    ? <div className="window-chrome-frame"><AppMenuBar pageLabel="Needs a restart" menuGroups={[]} onQuit={quit} /><div className="window-chrome-content">{screen}</div></div>
    : screen;
}
