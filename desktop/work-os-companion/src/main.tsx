import { applyBootTheme } from "./appearance";
import { diagnostics, installDiagnosticErrorHandlers } from "./diagnostics";
import { installBootTrace } from "./bootTrace";
import { isAvatarWindow } from "./entries/windowKind";

installDiagnosticErrorHandlers();
installBootTrace();
diagnostics.info("app.webview.start", "WebView booting", { search: window.location.search, origin: window.location.origin, userAgent: navigator.userAgent });

// Each window loads only its own entry: the floating companion never downloads
// or parses the main workspace, and the main window keeps its App eager inside
// its own entry. Routing happens before React renders, so neither window shows
// an extra fallback.
const avatar = isAvatarWindow(window.location.search);
if (avatar) {
  document.documentElement.classList.add("avatar-window");
  document.body.classList.add("avatar-window");
}
applyBootTheme();

const container = document.getElementById("root")!;
const mount = avatar
  ? import("./entries/avatarEntry").then(({ mountAvatar }) => mountAvatar(container))
  : import("./entries/appEntry").then(({ mountApp }) => mountApp(container));
mount.catch((error: unknown) => {
  diagnostics.error("app.entry.failed", "Window entry failed to load", { avatar, error: error instanceof Error ? error.message : String(error) });
  throw error;
});
