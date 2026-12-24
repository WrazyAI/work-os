import React from "react";
import ReactDOM from "react-dom/client";
import DebugWindow from "./DebugWindow";
import ErrorBoundary from "./ErrorBoundary";
import { diagnostics, installDiagnosticErrorHandlers } from "./diagnostics";
import { applyBootTheme } from "./appearance";
import { NotificationProvider } from "./NotificationFlyouts";
import "./styles/trail-face.css";
import "./styles/tokens-base.css";
import "./styles/notifications.css";
import "./styles/legacy-surfaces.css";
import "./debug.css";
import "./theme.css";

applyBootTheme();
installDiagnosticErrorHandlers();
diagnostics.info("app.webview.start", "Debugger WebView booting", { entry: "debug.html", userAgent: navigator.userAgent });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><NotificationProvider><ErrorBoundary><DebugWindow /></ErrorBoundary></NotificationProvider></React.StrictMode>,
);
