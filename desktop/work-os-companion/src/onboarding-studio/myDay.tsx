/** The end of every study: the shipped Paper Trail My Day with its own sample
 *  data. The studies open it in a frame so neither stylesheet reaches the other. */
import "../entries/appEntry";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { NotificationProvider } from "../NotificationFlyouts";
import { NotificationsBell } from "../NotificationsBell";
import { applyBootTheme } from "../appearance";
import TodayPreview from "../TodayPreview";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
applyBootTheme({ storage: { getItem: () => theme } });

const name = params.get("name")?.trim(), onShift = params.get("preview-state") === "active", none = () => undefined;

/** The fixture signs its avatar as someone else, and its sidebar has neither
 *  the bell nor the person the app shows there. Carry the setup answers over. */
function Sample() {
  const [bell, setBell] = useState(false);
  useEffect(() => {
    const avatar = document.querySelector(".mast-actions .avatar");
    if (avatar && params.get("who")) avatar.textContent = params.get("who");
  }, []);
  return <TodayPreview rail={{
    identity: { name: name || "Your profile", status: onShift ? { label: "On shift", tone: "on" } : { label: "Off shift", tone: "off" } },
    notifications: <NotificationsBell placement="rail" memoryCandidates={0} recap={null} overdueTasks={0} days={[]} loading={false} error={null}
      open={bell} onToggle={() => setBell(!bell)} onClose={() => setBell(false)} onSelect={none} onOpenMemory={none} onOpenRecap={none} onOpenOverdue={none} onRetry={none} />,
  }} />;
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={workOsQueryClient}>
    <NotificationProvider><Sample /></NotificationProvider>
  </QueryClientProvider>,
);
