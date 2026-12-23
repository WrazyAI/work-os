/** Where the administrator's welcome ends: the shipped Overview with its own
 *  sample data. Framed, so neither stylesheet reaches the other. */
import "../entries/appEntry";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { NotificationProvider } from "../NotificationFlyouts";
import { applyBootTheme } from "../appearance";
import AdminPreview from "../admin/AdminPreview";

const theme = new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light";
applyBootTheme({ storage: { getItem: () => theme } });

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={workOsQueryClient}><NotificationProvider><AdminPreview /></NotificationProvider></QueryClientProvider>,
);
