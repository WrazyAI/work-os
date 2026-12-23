import { useEffect, type ReactNode } from "react";
import AppMenuBar from "../../AppMenuBar";
import { ADMIN_MENU_SECTIONS, views } from "../../app/constants";
import { buildAppMenu } from "../../appMenu";
import { isMacOS } from "../../platform";
import { SIDEBAR_TOGGLE_EVENT } from "../../windowChrome";
import "../../window-chrome.css";
import type { Journey } from "../journey";

const none = () => undefined;
const places = views.filter((item) => item.id !== "evidence");

/** The app's own title bar, saying what App.tsx says at each point: only Quit
 *  until the workspace opens, then every place and the shift. Its menu can't
 *  go anywhere from a prototype, but it does fold My Day's sidebar. */
export default function TitleBar({ j, children }: { j: Journey; children: ReactNode }) {
  const desk = j.concept === "desk", reveal = j.concept === "reveal" || desk, open = j.step === "myday", onShift = j.scenario.attendance === "active" || j.scenario.attendance === "paused";
  const mac = isMacOS() || new URLSearchParams(location.search).get("platform") === "macos";
  // My Day is a frame here. The bar neither hears a click in it nor reaches its sidebar.
  useEffect(() => {
    const away = () => document.dispatchEvent(new PointerEvent("pointerdown"));
    const fold = () => document.querySelector<HTMLIFrameElement>(".a2-day iframe, .dk-app iframe")?.contentWindow?.dispatchEvent(new Event(SIDEBAR_TOGGLE_EVENT));
    window.addEventListener("blur", away); window.addEventListener(SIDEBAR_TOGGLE_EVENT, fold);
    return () => { window.removeEventListener("blur", away); window.removeEventListener(SIDEBAR_TOGGLE_EVENT, fold); };
  }, []);
  return <div className="a2-chrome" data-mac={mac || undefined}>
    <AppMenuBar
      pageLabel={desk ? "Overview" : open || (reveal && j.step === "connect") ? "My Day" : reveal ? "Your setup" : j.step === "connect" ? "Connect" : "Set up Work OS"}
      statusLabel={desk ? "Admin mode" : open ? (onShift ? "On shift" : "Off shift") : null}
      statusTone={desk ? "admin" : onShift ? "on" : "off"}
      menuGroups={open ? buildAppMenu({ admin: desk, mac, organizationName: j.workspace.name, destinations: desk ? ADMIN_MENU_SECTIONS : places, current: desk ? "overview" : "day", onNavigate: none, onSwitchWorkspace: desk ? () => { location.href = "../reveal/?step=myday"; } : undefined, otto: { visible: true, onToggle: none }, onGuide: none, onWhatsNew: reveal ? () => j.restart() : none, onDiagnostics: none }) : []}
      onQuit={none}
      variant={mac ? "mac" : "windows"}
    />
    {children}
  </div>;
}
