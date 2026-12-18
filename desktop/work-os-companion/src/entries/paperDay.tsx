// A standalone study of the existing My Day fixture. Never imported by the app.
import "./appEntry";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { NotificationProvider } from "../NotificationFlyouts";
import { applyBootTheme } from "../appearance";
import TodayPreview from "../TodayPreview";
import AppMenuBar from "../AppMenuBar";
import "./paperDay.css";

import type { TaskRow } from "../taskWorkspace";

const studyTasks: TaskRow[] = [
  {
    id: "study-1",
    title: "Polish the desktop launch animation",
    due_date: "2026-08-25",
    completed: false,
    priority: "high",
    subtask_total: 4,
    subtask_completed: 2,
  },
  {
    id: "study-2",
    title: "Update the onboarding illustrations",
    due_date: "2026-08-25",
    completed: false,
  },
  {
    id: "study-3",
    title: "Check contrast in dark mode",
    due_date: "2026-08-25",
    completed: false,
    subtask_total: 5,
    subtask_completed: 3,
  },
  {
    id: "study-4",
    title: "Send release notes to the team",
    due_date: "2026-08-25",
    completed: false,
  },
  {
    id: "study-5",
    title: "Review feedback from the design session",
    due_date: "2026-08-25",
    completed: false,
  },
];

const theme = new URLSearchParams(location.search).get("theme");
applyBootTheme(
  theme === "dark" || theme === "light"
    ? { storage: { getItem: () => theme } }
    : {},
);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={workOsQueryClient}>
    <NotificationProvider>
      <div className="window-chrome-frame">
        <AppMenuBar
          pageLabel="My Day"
          menuGroups={[]}
          onQuit={() => window.close()}
          variant="windows"
        />
        <div className="window-chrome-content">
          <TodayPreview sampleTasks={studyTasks} />
        </div>
      </div>
    </NotificationProvider>
  </QueryClientProvider>,
);
