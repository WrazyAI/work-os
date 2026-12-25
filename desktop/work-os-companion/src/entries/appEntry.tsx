import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import App from "../App";
import ErrorBoundary from "../ErrorBoundary";
import { PaperTrail } from "../PaperTrail";
import RestartScreen from "../RestartScreen";
import { NotificationProvider } from "../NotificationFlyouts";
import { QueryClientProvider } from "@tanstack/react-query";
import { startWorkOsQueryPersistence, workOsQueryClient } from "../queryClient";
import { withDevFrame } from "./devFrame";
const OnboardingPreview = lazy(() => import("../OnboardingPreview"));
const ConnectPreview = lazy(() => import("../ConnectPreview"));
const AvatarPreview = lazy(() => import("../AvatarPreview"));
const ChatPreview = lazy(() => import("../ChatPreview"));
const EodPreview = lazy(() => import("../EodPreview"));
const InsightsSynthesisPreview = lazy(() => import("../InsightsSynthesisPreview"));
// Dev-only: the constant condition lets the production build drop these chunks.
const SettingsPaper = import.meta.env.DEV ? lazy(() => import("../SettingsPaper")) : App;
// `?preview-evidence` is the production page; adding `paper=` opens the prototype.
const EvidencePaper = import.meta.env.DEV ? lazy(() => import("../EvidencePaper")) : App;
const EvidencePreviewPage = import.meta.env.DEV ? lazy(() => import("../EvidencePreviewPage")) : App;
const InsightsPreview = import.meta.env.DEV ? lazy(() => import("../InsightsPreview")) : App;
const InsightsGallery = import.meta.env.DEV ? lazy(() => import("../InsightsGallery")) : App;
// Sample records stay out of the installed app, not just out of reach.
const AdminPreview = import.meta.env.DEV ? lazy(() => import("../admin/AdminPreview")) : App;
const EodOutstandingPreview = lazy(() => import("../EodOutstandingPreview"));
const ActivityIntervalPreview = lazy(() => import("../ActivityIntervalPreview"));
const TasksPreview = lazy(() => import("../TasksPreview"));
const TaskDesignGallery = lazy(() => import("../TaskDesignGallery"));
const TodayPreview = lazy(() => import("../TodayPreview"));
const RailPreview = import.meta.env.DEV ? lazy(() => import("../RailPreview")) : App;
const ChromePreview = import.meta.env.DEV ? lazy(() => import("../ChromePreview")) : App;
const PlanningPreview = lazy(() => import("../PlanningPreview"));
const LoadingPreview = lazy(() => import("../LoadingPreview"));
const SkeletonsPreview = lazy(() => import("../SkeletonsPreview"));
const OttoPreview = lazy(() => import("../OttoPreview"));
const MemoryPreview = lazy(() => import("../MemoryPreview"));
const SettingsPreview = lazy(() => import("../SettingsPreview"));
const SettingsWorkspacePreview = lazy(() => import("../SettingsWorkspacePreview"));
const ProfilePreview = lazy(() => import("../ProfilePreview"));
const WinterPreview = import.meta.env.DEV ? lazy(() => import("../winter/WinterPreview")) : null;
import "../styles/tokens-base.css";
import "../styles/notifications.css";
import "../styles/legacy-surfaces.css";
import "../sessionGate.css";
import "../styles/workspace-shell.css";
import "../styles/workspace-surfaces.css";
import "../settings-workspace.css";
import "../styles/dashboard.css";
import "../sidebar.css";
import "../styles/notification-center.css";
import "../task-design-gallery.css";
import "../loading.css";
import "../onboarding-stage.css";
import "../onboarding-form.css";
import "../styles/connect-sheet.css";
import "../otto.css";
import "../signal-spirit.css";
import "../work-os-chat.css";
import "../chat/chat.css";
import "../avatar.css";
import "../accessibility.css";
import "../chat/conversation.css";
import "../chat/relay.css";
import "../chat/tool-surfaces.css";
import "../chat/recaps.css";
import "../screenshots.css";
import "../chat/speech.css";
import "../adminOtto/adminOtto.css";
import "../window-chrome.css";
import "../theme.css";
import "../theme-prompt.css";
import "../styles/my-day.css";
import "../styles/paper-tasks.css";
import "../styles/paper-sheets.css";
import "../styles/paper-planning.css";
import "../styles/eod-letter.css";
import "../styles/folio-settings.css";

/** The main window: the employee/admin workspace stays eager inside this entry
 * (docs/performance-implementation.md §G), and only the floating companion's
 * separate entry avoids loading it. */
export function mountApp(container: HTMLElement): void {
  const params = new URLSearchParams(window.location.search);
  const Root = import.meta.env.DEV && params.has("preview-rail") ? RailPreview
    : import.meta.env.DEV && params.has("preview-chrome") ? ChromePreview
    : import.meta.env.DEV && params.has("preview-connect") ? ConnectPreview
    : import.meta.env.DEV && params.has("preview-onboarding") ? OnboardingPreview
    : import.meta.env.DEV && params.has("preview-avatar") ? AvatarPreview
    : import.meta.env.DEV && params.has("preview-chat") ? ChatPreview
    : import.meta.env.DEV && params.has("preview-task-options") ? TaskDesignGallery
    : import.meta.env.DEV && params.has("preview-tasks") ? TasksPreview
    : import.meta.env.DEV && params.has("preview-today") ? TodayPreview
    : import.meta.env.DEV && params.has("preview-loading") ? LoadingPreview
    : import.meta.env.DEV && params.has("preview-skeletons") ? SkeletonsPreview
    : import.meta.env.DEV && (params.has("preview-otto") || params.has("preview-mascot") || params.has("preview-signal-spirit")) ? OttoPreview
    : import.meta.env.DEV && params.has("preview-memory") ? MemoryPreview
    : import.meta.env.DEV && params.has("preview-settings-paper") ? SettingsPaper
    : import.meta.env.DEV && params.has("preview-settings-workspace") ? SettingsWorkspacePreview
    : import.meta.env.DEV && params.has("preview-settings") ? SettingsPreview
    : import.meta.env.DEV && params.has("preview-profile") ? ProfilePreview
    : import.meta.env.DEV && params.has("preview-plan") ? PlanningPreview
    : import.meta.env.DEV && params.has("preview-eod") ? EodPreview
    : import.meta.env.DEV && params.has("preview-evidence") ? (params.has("paper") ? EvidencePaper : EvidencePreviewPage)
    : import.meta.env.DEV && params.has("preview-admin") ? AdminPreview
    : import.meta.env.DEV && params.has("preview-insights-gallery") ? InsightsGallery
    : import.meta.env.DEV && params.has("preview-insights") ? InsightsPreview
    : import.meta.env.DEV && params.has("preview-insights-synthesis") ? InsightsSynthesisPreview
    : import.meta.env.DEV && params.has("preview-outstanding") ? EodOutstandingPreview
    : import.meta.env.DEV && params.has("preview-activity-intervals") ? ActivityIntervalPreview
    : App;

  startWorkOsQueryPersistence(workOsQueryClient);

  ReactDOM.createRoot(container).render(<React.StrictMode><QueryClientProvider client={workOsQueryClient}><NotificationProvider><ErrorBoundary fallback={(error) => <RestartScreen error={error} />}><Suspense fallback={<PaperTrail stage="Opening Work OS" />}>{withDevFrame(<Root />)}{WinterPreview && Root !== App && params.has("season") && <WinterPreview />}</Suspense></ErrorBoundary></NotificationProvider></QueryClientProvider></React.StrictMode>);
}
