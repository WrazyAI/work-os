/** The end of every study: the shipped Paper Trail My Day with its own sample
 *  data. The studies open it in a frame so neither stylesheet reaches the other. */
import "../entries/appEntry";
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { NotificationProvider } from "../NotificationFlyouts";
import { applyBootTheme } from "../appearance";
import TodayPreview from "../TodayPreview";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
applyBootTheme({ storage: { getItem: () => theme } });

/** The fixture signs its avatar as someone else; carry the setup answers over. */
function Sample() {
  useEffect(() => {
    const avatar = document.querySelector(".mast-actions .avatar");
    if (avatar && params.get("who")) avatar.textContent = params.get("who");
  }, []);
  return <TodayPreview />;
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={workOsQueryClient}>
    <NotificationProvider><Sample /></NotificationProvider>
  </QueryClientProvider>,
);
