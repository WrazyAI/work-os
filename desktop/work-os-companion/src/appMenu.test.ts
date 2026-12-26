import { describe, expect, it, vi } from "vitest";
import { ADMIN_MENU_SECTIONS, views } from "./app/constants";
import { buildAppMenu, type AppMenuInput } from "./appMenu";
import { nativeMenuModel } from "./nativeMenuModel";

const input = (change: Partial<AppMenuInput> = {}): AppMenuInput => ({
  admin: false, mac: false, organizationName: "Wrazy Labs", destinations: views.filter((item) => item.id !== "evidence"), current: "tasks",
  onNavigate: vi.fn(), onSwitchWorkspace: vi.fn(), otto: { visible: true, onToggle: vi.fn() }, onGuide: vi.fn(), onWhatsNew: vi.fn(), onDiagnostics: vi.fn(),
  ...change,
});
const ids = (value: AppMenuInput) => buildAppMenu(value).flatMap((group) => group.items.map((item) => item.id));

describe("the Work OS menu", () => {
  it("keeps every place and action, by stable id", () => {
    expect(ids(input())).toEqual([
      "workspace:organization", "workspace:admin",
      "go:day", "go:tasks", "go:review", "go:insights", "go:settings",
      "view:sidebar", "view:otto", "help:guide", "help:new", "help:diagnostics",
    ]);
    expect(ids(input({ admin: true, destinations: ADMIN_MENU_SECTIONS, current: "people" }))).toEqual([
      "workspace:organization", "workspace:employee",
      "go:overview", "go:people", "go:tasks", "go:review", "go:payroll", "go:insights", "go:evidence", "go:settings",
      "view:sidebar", "view:otto", "help:guide", "help:new", "help:diagnostics",
    ]);
  });

  it("offers only what this account and window can do", () => {
    const list = ids(input({ onSwitchWorkspace: undefined, otto: undefined, onGuide: undefined, onDiagnostics: undefined }));
    expect(list.filter((id) => !id?.startsWith("go:"))).toEqual(["workspace:organization", "view:sidebar", "help:new"]);
  });

  it("gives every place the sidebar's icon and every action one of its own", () => {
    for (const admin of [false, true]) {
      const items = buildAppMenu(input({ admin, destinations: admin ? ADMIN_MENU_SECTIONS : views })).flatMap((group) => group.items);
      expect(items.filter((item) => !item.caption && !item.icon)).toEqual([]);
    }
  });

  it("mirrors into the macOS menu bar without its in-window dressing", () => {
    const value = input({ mac: true });
    const model = nativeMenuModel(buildAppMenu(value));
    expect(model.groups.map((group) => group.label)).toEqual(["Workspace", "Go", "View", "Help"]);
    expect(model.groups[0]?.items[0]).toEqual({ id: "menu:workspace:organization", label: "Wrazy Labs", checked: false, enabled: false });
    expect(model.groups[1]?.items[1]).toEqual({ id: "menu:go:tasks", label: "Tasks & Recaps", checked: true, enabled: false });
    expect(model.groups[1]?.items[4]?.accelerator).toBe("CmdOrCtrl+,");
    model.actions.get("menu:go:insights")?.();
    expect(value.onNavigate).toHaveBeenCalledWith("insights");
  });
});
