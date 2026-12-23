import { useState } from "react";
import AdminPreview from "./admin/AdminPreview";
import AppMenuBar from "./AppMenuBar";
import { ADMIN_MENU_SECTIONS, views } from "./app/constants";
import { buildAppMenu } from "./appMenu";
import TodayPreview from "./TodayPreview";

/** DEV-only: `?preview-chrome` is the title bar with the full menu, including
 * the entries only the installed app has. Add `mac`, `admin`, `off`, `nightly`,
 * `bare`, `update=Update ready`, `org=…` or `page=…` for its other states. */
export default function ChromePreview() {
  const params = new URLSearchParams(window.location.search);
  const mac = params.has("mac");
  const [admin, setAdmin] = useState(params.has("admin"));
  const [current, setCurrent] = useState(admin ? "overview" : "day");
  const [otto, setOtto] = useState(true);
  const [said, setSaid] = useState("");
  const destinations = admin ? ADMIN_MENU_SECTIONS : views.filter((item) => item.id !== "evidence");
  const groups = params.has("bare") ? [] : buildAppMenu({
    admin,
    mac,
    organizationName: params.get("org") ?? "Wrazy Labs",
    destinations,
    current,
    onNavigate: setCurrent,
    onSwitchWorkspace: params.has("solo") ? undefined : () => { setAdmin(!admin); setCurrent(admin ? "day" : "overview"); },
    otto: { visible: otto, onToggle: () => setOtto(!otto) },
    onGuide: () => setSaid("guide"),
    onWhatsNew: () => setSaid("whats-new"),
    onDiagnostics: () => setSaid("diagnostics"),
  });
  const update = params.get("update");
  return <div className="window-chrome-frame" data-chrome-preview={said}>
    <AppMenuBar
      pageLabel={params.get("page") ?? destinations.find((item) => item.id === current)?.label ?? "Work OS"}
      statusLabel={params.has("bare") ? null : admin ? "Admin mode" : params.has("off") ? "Off shift" : "On shift"}
      statusTone={admin ? "admin" : params.has("off") ? "off" : "on"}
      menuGroups={groups}
      onQuit={() => setSaid("quit")}
      variant={mac ? "mac" : "windows"}
      nightly={params.has("nightly")}
      updateTab={update ? { label: update, onOpen: () => setSaid("update") } : null}
    />
    <div className="window-chrome-content">{admin ? <AdminPreview /> : <TodayPreview />}</div>
  </div>;
}
