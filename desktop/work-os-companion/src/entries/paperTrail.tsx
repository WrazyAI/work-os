// Standalone preview only. No vault, attendance or session requests.
import "./appEntry";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { NotificationProvider } from "../NotificationFlyouts";
import { applyBootTheme, watchSystemTheme } from "../appearance";
import { BootOverlay } from "../BootHandoff";
import TodayPreview from "../TodayPreview";

// The simulator controls only data availability. Rendering and the exit are production code.
function Preview() {
  const [surface, setSurface] = useState<
    "vault_loading" | "data_loading" | "workspace"
  >("vault_loading");
  useEffect(() => {
    const read = window.setTimeout(() => setSurface("data_loading"), 1250);
    const ready = window.setTimeout(() => setSurface("workspace"), 2850);
    const stop = watchSystemTheme(() => {
      if (document.documentElement.dataset.themePreference === "system")
        applyBootTheme();
    });
    return () => {
      clearTimeout(read);
      clearTimeout(ready);
      stop();
    };
  }, []);
  return (
    <BootOverlay surface={surface}>
      <TodayPreview />
    </BootOverlay>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={workOsQueryClient}>
    <NotificationProvider>
      <Preview />
    </NotificationProvider>
  </QueryClientProvider>,
);
