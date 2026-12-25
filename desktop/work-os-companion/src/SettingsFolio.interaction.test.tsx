// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentAccessSettings } from "./AgentAccessSettings";
import AdminWorkspace from "./admin/AdminWorkspace";
import { adminSettingsPages, type AdminSettingsPageId } from "./AdminSettingsWorkspace";
import { NotificationProvider } from "./NotificationFlyouts";
import type { PersonalSettingsProps } from "./PersonalSettings";
import { PersonInk } from "./PersonInk";
import { SettingsConfirmAction } from "./SettingsConfirmAction";
import { SETTINGS_BODY_CLASS, SettingsSidebar } from "./SettingsSidebar";
import { SettingsPageHead } from "./SettingsPageHead";
import { useSettingsNavigation, useSettingsScopeMemory } from "./settingsNavigation";
import { SETTINGS_PAGES } from "./settingsSections";
import { VoicePicker } from "./VoicePicker";

/** What an employee on a Stable build can open: everything but Diagnostics. */
const EMPLOYEE_PAGES = SETTINGS_PAGES.filter((page) => !page.requiresDiagnostics);

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => { run(0); return 0; });
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const click = async (element: HTMLElement | null) => { await act(async () => { element!.focus(); element!.click(); }); };
const press = async (target: EventTarget, key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  await act(async () => { target.dispatchEvent(event); });
  return event;
};
const type = async (value: string) => {
  const input = $<HTMLInputElement>(".settings-finder input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return input;
};
const results = () => Array.from(document.querySelectorAll<HTMLElement>("[data-settings-result]")).map((row) => row.dataset.settingsResult);

function EmployeeSettings({ gate, diagnostics = false }: { gate?: (run: () => void) => void; diagnostics?: boolean }) {
  const nav = useSettingsNavigation(true, diagnostics);
  const page = nav.pages.find((entry) => entry.id === nav.active)!;
  return <>
    <SettingsSidebar
      active={nav.active}
      pages={nav.pages}
      onSelect={(next) => (gate ? gate(() => nav.selectPage(next)) : nav.selectPage(next))}
      onBack={() => undefined}
      hasPersonalRecord
      displayName="Ada Okafor"
    />
    <SettingsPageHead page={page} />
  </>;
}

function AdminSettings() {
  const pages = adminSettingsPages(true, true);
  const [active, setActive] = useState<AdminSettingsPageId>("workspace-status");
  const { pageForScope } = useSettingsScopeMemory(pages, active);
  return <SettingsSidebar active={active} pages={pages} role="admin" pageForScope={pageForScope} onSelect={setActive} onBack={() => undefined} hasPersonalRecord displayName="Ada Okafor" />;
}

describe("the settings finder", () => {
  it("opens Voice when Enter follows “Voice”, closes, and stays closed", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    await click($(".settings-find"));
    expect(document.activeElement).toBe($(".settings-finder input"));
    const input = await type("Voice");
    expect(results()[0]).toBe("voice");

    // Enter must be consumed: focus returns to the opener on close, and an
    // unconsumed Enter would press it and reopen the finder.
    const enter = await press(input, "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect($(".settings-finder")).toBeNull();
    expect($("#settings-page-title")!.textContent).toBe("Voice");
    expect(document.activeElement).toBe($("#settings-page-title"));
    expect($('[data-settings-nav="voice"]')!.getAttribute("aria-current")).toBe("page");
    expect(localStorage.getItem("work-os.settings-page")).toBe("voice");
  });

  it("explains an empty result and does nothing on Enter", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    await click($(".settings-find"));
    const input = await type("zzzz");
    expect($(".settings-finder-empty")!.textContent).toContain("No settings match “zzzz”");
    await press(input, "Enter");
    expect($(".settings-finder")).not.toBeNull();
    await click($(".settings-finder-empty button"));
    expect(results()).toHaveLength(EMPLOYEE_PAGES.length);
    expect(document.activeElement).toBe(input);
  });

  it("walks results with the arrow keys and returns to the field", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    await click($(".settings-find"));
    const input = await type("voice");
    await press(input, "ArrowDown");
    expect((document.activeElement as HTMLElement).dataset.settingsResult).toBe("voice");
    await press(document.activeElement!, "ArrowDown");
    expect((document.activeElement as HTMLElement).dataset.settingsResult).toBe("general");
    await press(document.activeElement!, "ArrowUp");
    await press(document.activeElement!, "ArrowUp");
    expect(document.activeElement).toBe(input);
  });

  it("opens with Ctrl+K or Cmd+K, but never over another dialog", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    const other = document.createElement("div");
    other.setAttribute("aria-modal", "true");
    document.body.append(other);
    expect((await press(window, "k", { ctrlKey: true })).defaultPrevented).toBe(false);
    expect($(".settings-finder")).toBeNull();
    other.remove();
    await press(window, "k");
    expect($(".settings-finder")).toBeNull();
    expect((await press(window, "k", { metaKey: true })).defaultPrevented).toBe(true);
    expect($(".settings-finder")).not.toBeNull();
  });

  it("routes a result through the unsaved-changes fence like any other navigation", async () => {
    const held: (() => void)[] = [];
    await act(async () => root.render(<EmployeeSettings gate={(run) => held.push(run)} />));
    await click($(".settings-find"));
    await press(await type("Voice"), "Enter");
    expect(held).toHaveLength(1);
    expect($("#settings-page-title")!.textContent).toBe("General");
  });

  it("lets an administrator search both scopes and names each result's scope", async () => {
    await act(async () => root.render(<AdminSettings />));
    await click($(".settings-find"));
    expect(results()).toHaveLength(19);
    expect(Array.from(document.querySelectorAll(".settings-finder h3")).map((node) => node.textContent)).toEqual(["Personal", "Workspace"]);
    const input = await type("access");
    expect($('[data-settings-result="members"]')!.textContent).toContain("Workspace");
    expect($('[data-settings-result="session"]')!.textContent).toContain("Personal");
    await press(await type("voice"), "Enter");
    expect(input.isConnected).toBe(false);
    expect($('.settings-scope [aria-pressed="true"]')!.textContent).toBe("Personal");
    expect($('[aria-current="page"]')!.dataset.settingsNav).toBe("voice");
  });
});

describe("the settings index", () => {
  it("lists Diagnostics only for administrators and Nightly builds", async () => {
    // A page kept from an earlier Nightly falls back to one that is listed.
    localStorage.setItem("work-os.settings-page", "diagnostics");
    await act(async () => root.render(<EmployeeSettings />));
    expect(host.textContent).not.toContain("Diagnostics");
    expect(host.querySelector("h2, h1")?.textContent).not.toBe("");
    await act(async () => root.render(<EmployeeSettings diagnostics />));
    expect(host.textContent).toContain("Diagnostics");
    expect(adminSettingsPages(true).map((page) => page.id)).toContain("diagnostics");
  });

  it("returns each scope to the page last opened there", async () => {
    await act(async () => root.render(<AdminSettings />));
    const scope = (label: string) => Array.from(document.querySelectorAll<HTMLElement>(".settings-scope button")).find((node) => node.textContent === label)!;
    const active = () => $('[aria-current="page"]')!.dataset.settingsNav;
    expect($('[data-settings-nav="recap-follows"]')).toBeNull();
    await click($('[data-settings-nav="members"]'));
    await click(scope("Personal"));
    expect(active()).toBe("general");
    expect($('[data-settings-nav="members"]')).toBeNull();
    await click($('[data-settings-nav="recap-follows"]'));
    await click(scope("Workspace"));
    expect(active()).toBe("members");
    await click(scope("Personal"));
    expect(active()).toBe("recap-follows");
  });

  it("shows administrators the memories waiting for review beside Otto memory", async () => {
    const noop = () => undefined;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const renderAdmin = async (count: number) => act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider>
      <AdminWorkspace
        session={{ organizationId: "org-test", role: "admin", personId: "p-admin", userId: "u-admin", featureFlags: {} }}
        notifications={null}
        section="settings"
        focus={{}}
        onNavigate={noop}
        onOpenRecaps={noop}
        onSignOut={noop}
        personalSettingsProps={{ hasPersonalRecord: true } as PersonalSettingsProps}
        settingsCounts={{ otto: { count, label: `${count} Otto memories need review` } }}
      />
    </NotificationProvider></QueryClientProvider>));
    await renderAdmin(120);
    await click(Array.from(document.querySelectorAll<HTMLElement>(".settings-scope button")).find((node) => node.textContent === "Personal")!);
    const row = () => $('[data-settings-nav="otto"]')!;
    expect(row().getAttribute("aria-label")).toBe("Otto memory, 120 Otto memories need review");
    expect(row().querySelector(".settings-nav-count")!.textContent).toBe("99+");
    await renderAdmin(0);
    expect(row().getAttribute("aria-label")).toBe("Otto memory");
    expect(row().querySelector(".settings-nav-count")).toBeNull();
  });

  it("moves with the arrow keys and opens Profile from the identity row", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    await press($('[data-settings-nav="general"]')!, "ArrowDown");
    expect($("#settings-page-title")!.textContent).toBe("Appearance");
    expect((document.activeElement as HTMLElement).dataset.settingsNav).toBe("appearance");
    await press(document.activeElement!, "End");
    expect($("#settings-page-title")!.textContent).toBe("Reset");
    await click($(".settings-profile-row"));
    expect($("#settings-page-title")!.textContent).toBe("Profile");
  });

  it("scopes the Folio styles to the time Settings is on screen", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    expect(document.body.classList.contains(SETTINGS_BODY_CLASS)).toBe(true);
    await act(async () => root.render(null));
    expect(document.body.classList.contains(SETTINGS_BODY_CLASS)).toBe(false);
  });
});

describe("a confirmed settings action", () => {
  it("runs only after the confirmation, once", async () => {
    const onConfirm = vi.fn();
    await act(async () => root.render(<SettingsConfirmAction title="Restart onboarding?" detail="Your role stays." confirmLabel="Restart onboarding" onConfirm={onConfirm}>Reset</SettingsConfirmAction>));
    const open = () => click(host.querySelector("button"));
    await open();
    expect(document.activeElement!.textContent).toBe("Cancel");
    await click($(".settings-confirm-actions button"));
    expect($(".settings-confirm")).toBeNull();
    await open();
    await act(async () => { $(".settings-confirm")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect($(".settings-confirm")).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    await open();
    await click($('.settings-confirm-actions [data-kind="danger"]'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect($(".settings-confirm")).toBeNull();
  });

  it("cannot be confirmed once the action becomes unavailable", async () => {
    const onConfirm = vi.fn();
    const render = (disabled: boolean) => act(async () => root.render(<SettingsConfirmAction disabled={disabled} title="Sign out?" detail="You will need to sign in again." confirmLabel="Sign out" onConfirm={onConfirm}>Leave</SettingsConfirmAction>));
    await render(false);
    await click(host.querySelector("button"));
    await render(true);
    await click($('.settings-confirm-actions [data-kind="danger"]'));
    expect(onConfirm).not.toHaveBeenCalled();
    await render(false);
    await click($('.settings-confirm-actions [data-kind="danger"]'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("auditioning a voice", () => {
  class FakeAudio extends EventTarget {
    static made: FakeAudio[] = [];
    static reject = false;
    paused = true;
    constructor(public src: string) { super(); FakeAudio.made.push(this); }
    play() { this.paused = false; return FakeAudio.reject ? Promise.reject(new Error("blocked")) : Promise.resolve(); }
    pause() { this.paused = true; }
  }
  const play = (label: string) => $(`[aria-label="Play the ${label} sample"]`);
  beforeEach(() => { FakeAudio.made = []; FakeAudio.reject = false; vi.stubGlobal("Audio", FakeAudio); });

  it("plays one sample at a time without choosing it, and stops when the page closes", async () => {
    const onChange = vi.fn();
    await act(async () => root.render(<VoicePicker value="Kore" onChange={onChange} />));
    await click(play("Warm"));
    await click(play("Calm"));
    const [warm, calm] = FakeAudio.made;
    expect([warm!.paused, calm!.paused]).toEqual([true, false]);
    // The replaced clip ending late must not clear the clip now playing.
    await act(async () => { warm!.dispatchEvent(new Event("ended")); });
    expect($('[aria-label="Stop the Calm sample"]')).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => root.render(null));
    expect(calm!.paused).toBe(true);
  });

  it("stops on a second press and says when a sample cannot play", async () => {
    await act(async () => root.render(<VoicePicker value="Kore" onChange={() => undefined} />));
    await click(play("Bright"));
    await click($('[aria-label="Stop the Bright sample"]'));
    expect(FakeAudio.made[0]!.paused).toBe(true);
    expect(play("Bright")).not.toBeNull();
    FakeAudio.reject = true;
    await click(play("Deep"));
    expect($(".voice-picker-error")!.textContent).toContain("could not play");
    expect(play("Deep")).not.toBeNull();
  });
});

describe("moving between pages in a narrow window", () => {
  const options = () => Array.from(document.querySelectorAll<HTMLOptionElement>(".settings-section-picker option")).map((option) => option.value);
  const choose = async (value: string) => {
    const picker = $<HTMLSelectElement>(".settings-section-picker select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(picker, value);
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };

  it("offers every employee page, no workspace page, and opens the chosen one", async () => {
    await act(async () => root.render(<EmployeeSettings />));
    expect(options()).toHaveLength(EMPLOYEE_PAGES.length);
    expect(options()).not.toContain("members");
    await choose("voice");
    expect($("#settings-page-title")!.textContent).toBe("Voice");
  });

  it("follows the administrator's scope", async () => {
    await act(async () => root.render(<AdminSettings />));
    expect(options()).toEqual(expect.arrayContaining(["members", "teams"]));
    expect(options()).not.toContain("profile");
  });

  it("stays on the page when leaving it is refused", async () => {
    const gate = vi.fn();
    await act(async () => root.render(<EmployeeSettings gate={gate} />));
    const before = $<HTMLSelectElement>(".settings-section-picker select")!.value;
    await choose("about");
    expect(gate).toHaveBeenCalledTimes(1);
    expect($<HTMLSelectElement>(".settings-section-picker select")!.value).toBe(before);
  });
});

describe("a person's initials", () => {
  it("keeps whole characters and falls back when there is no name", async () => {
    await act(async () => root.render(<><PersonInk name="𠮷田 太郎" /><PersonInk name="ada okafor lane" /><PersonInk name=" " /></>));
    expect(Array.from(host.querySelectorAll(".person-ink")).map((ink) => ink.textContent)).toEqual(["𠮷太", "AO", "?"]);
  });
});

describe("a change made offline", () => {
  it("says it is waiting instead of looking stuck or saved", async () => {
    const client = new QueryClient();
    client.setQueryData(["work-os", "agent-tokens", "admin"], { tokens: [] });
    onlineManager.setOnline(false);
    try {
      await act(async () => root.render(<QueryClientProvider client={client}><AgentAccessSettings surface="admin" apiBase="" /></QueryClientProvider>));
      const field = $<HTMLInputElement>('[aria-label="Token name"]')!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "QA");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await click($('.agent-access-create [data-kind="primary"]'));
      // The query client reports a held change on a later tick.
      await act(async () => { await vi.waitFor(() => expect($(".agent-access-waiting")).not.toBeNull()); });
      expect($(".agent-access-waiting")!.textContent).toContain("isn’t saved yet");
      expect($(".agent-access-secret")).toBeNull();
      expect($<HTMLInputElement>('[aria-label="Token name"]')!.value).toBe("QA");
    } finally {
      client.clear();
      onlineManager.setOnline(true);
    }
  });
});

describe("the Folio stylesheet", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/folio-settings.css"), "utf8");

  it("prints the approved dark palette, not the theme's own greys", () => {
    const dark = css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("/* The shared component tokens"));
    for (const [token, value] of Object.entries({
      canvas: "#232422", raised: "#2c2d2b", inset: "#30312f", deep: "#1d1e1c", ink: "#f6f4ec", low: "#b6b5a9", lime: "#c3ef58", line: "rgba(246, 244, 236, .2)",
    })) expect(dark).toContain(`--fs-${token}: ${value};`);
    expect(css).not.toMatch(/#242527|#303133/i);
  });

  it("keeps the current page lime while it is hovered", () => {
    expect(css).toContain(".settings-nav-item:not(.is-active)");
    expect(css).toMatch(/\.settings-nav-item\.is-active,\s*body\.folio-settings-open \.settings-nav-item\.is-active:hover \{\s*background: var\(--fs-lime\);\s*color: var\(--fs-lime-ink\);/);
  });

  it("styles nothing outside Settings", () => {
    const allowed = /folio-settings-open|\.memory-modal|\.suggestion-modal|\.time-field|\.theme-preview|\.person-ink|\.voice-picker-error/;
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+(?=\{)/g) ?? [];
    const loose = rules.map((rule) => rule.trim()).filter((rule) => !rule.startsWith("@") && !/^(from|to)$/.test(rule) && !allowed.test(rule));
    expect(loose).toEqual([]);
    // A pseudo-element inside :is() is invalid and silently drops its rule.
    expect(rules.filter((rule) => /:(is|where|not)\([^)]*::/.test(rule))).toEqual([]);
  });
});
