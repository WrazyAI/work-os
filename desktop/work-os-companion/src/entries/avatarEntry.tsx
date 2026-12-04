import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import AvatarApp from "../AvatarApp";
import ErrorBoundary from "../ErrorBoundary";
import { NotificationProvider } from "../NotificationFlyouts";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { withDevFrame } from "./devFrame";
// One aggregate stylesheet (see avatar-entry.css for why it is not a list of
// imports here).
import "./avatar-entry.css";

/** The always-on floating companion. It never loads the main workspace. */
export function mountAvatar(container: HTMLElement): void {
  ReactDOM.createRoot(container).render(<React.StrictMode><QueryClientProvider client={workOsQueryClient}><NotificationProvider><ErrorBoundary><Suspense fallback={null}>{withDevFrame(<AvatarApp />)}</Suspense></ErrorBoundary></NotificationProvider></QueryClientProvider></React.StrictMode>);
}
