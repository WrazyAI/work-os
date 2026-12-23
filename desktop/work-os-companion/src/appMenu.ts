import { ArrowLeftRight, BookOpen, Eye, EyeOff, PanelLeft, ScrollText, Sparkles } from "lucide-react";
import type { AppMenuGroup, AppMenuItem } from "./AppMenuBar";
import { ottoVisibilityMenuItem } from "./ottoVisibility";
import { destinationIcon } from "./SidebarNav";
import { SIDEBAR_TOGGLE_EVENT, shortcutLabel } from "./windowChrome";

export type AppMenuInput = {
  admin: boolean;
  mac: boolean;
  organizationName: string | null | undefined;
  destinations: ReadonlyArray<{ id: string; label: string }>;
  current: string;
  onNavigate: (id: string) => void;
  /** Left out for accounts with a single workspace. */
  onSwitchWorkspace?: (() => void) | undefined;
  /** Left out where there is no floating companion window to show. */
  otto?: { visible: boolean | null; onToggle: () => void } | undefined;
  /** Left out on pages without a guide. */
  onGuide?: (() => void) | undefined;
  onWhatsNew: () => void;
  onDiagnostics?: (() => void) | undefined;
};

/** Workspace, Go, View and Help, once, for the title bar's menu and the macOS
 * menu bar. Item ids are the contract the native menu maps clicks by. */
export function buildAppMenu(input: AppMenuInput): AppMenuGroup[] {
  const { admin, mac, current, onNavigate, onSwitchWorkspace, otto, onGuide, onWhatsNew, onDiagnostics } = input;

  const workspace: AppMenuItem[] = [{
    id: "workspace:organization",
    label: input.organizationName?.trim() || "Work OS workspace",
    caption: admin ? "Administration" : "My workspace",
    disabled: true,
  }];
  if (onSwitchWorkspace) workspace.push(admin
    ? { id: "workspace:employee", label: "Switch to my workspace", icon: ArrowLeftRight, onSelect: onSwitchWorkspace }
    : { id: "workspace:admin", label: "Switch to Administration", icon: ArrowLeftRight, onSelect: onSwitchWorkspace });

  const go: AppMenuItem[] = input.destinations.map(({ id, label }) => ({
    id: `go:${id}`,
    label,
    icon: destinationIcon(id),
    checked: id === current,
    disabled: id === current,
    ...(id === "settings" ? { shortcut: shortcutLabel(",", mac), accelerator: "CmdOrCtrl+," } : {}),
    onSelect: () => onNavigate(id),
  }));

  const view: AppMenuItem[] = [{
    id: "view:sidebar",
    label: "Toggle sidebar",
    icon: PanelLeft,
    shortcut: shortcutLabel("B", mac),
    accelerator: "CmdOrCtrl+B",
    onSelect: () => window.dispatchEvent(new Event(SIDEBAR_TOGGLE_EVENT)),
  }];
  if (otto) view.push({ ...ottoVisibilityMenuItem(otto.visible, otto.onToggle), icon: otto.visible ? EyeOff : Eye });

  const help: AppMenuItem[] = [];
  if (onGuide) help.push({ id: "help:guide", label: "How Work OS works", icon: BookOpen, onSelect: onGuide });
  help.push({ id: "help:new", label: "What’s new", icon: Sparkles, onSelect: onWhatsNew });
  if (onDiagnostics) help.push({ id: "help:diagnostics", label: "Diagnostics", icon: ScrollText, onSelect: onDiagnostics });

  return [
    { label: "Workspace", items: workspace },
    { label: "Go", primary: true, items: go },
    { label: "View", items: view },
    { label: "Help", items: help },
  ];
}
