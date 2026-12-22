// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BootOverlay } from "./BootHandoff";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
type Surface = Parameters<typeof BootOverlay>[0]["surface"];
const show = (surface: Surface) => act(async () => root.render(<BootOverlay surface={surface}><div id="content">{surface}</div></BootOverlay>));
const title = () => host.querySelector(".trail-screen h1")?.textContent ?? null;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("opening administration", () => {
  it("covers a switch, mounts the workspace the moment it is ready, then goes away", async () => {
    await show("workspace");
    expect(title()).toBeNull();
    await show("admin_loading");
    expect(title()).toBe("Administration");
    expect(host.querySelector("#content")).toBeNull();
    await show("admin");
    expect(host.querySelector("#content")).not.toBeNull();
    expect(host.querySelector(".trail-screen")?.getAttribute("aria-hidden")).toBe("true");
    await act(async () => { vi.advanceTimersByTime(400); });
    await act(async () => { vi.advanceTimersByTime(650); });
    expect(host.querySelector(".trail-screen")).toBeNull();
  });

  it("never appears when administration is already loaded", async () => {
    await show("workspace");
    await show("admin");
    expect(host.querySelector(".trail-screen")).toBeNull();
    expect(host.querySelector("#content")).not.toBeNull();
  });

  it("keeps the launch cards when the app opens straight into administration", async () => {
    await show("data_loading");
    await show("admin_loading");
    expect(title()).toBe("Wrazy HQ");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Opening your team’s workspace");
  });

  it("deals administration's cards again on a later switch in the same session", async () => {
    await show("data_loading");
    await show("workspace");
    await act(async () => { vi.advanceTimersByTime(400); });
    await act(async () => { vi.advanceTimersByTime(650); });
    await show("admin_loading");
    expect(title()).toBe("Administration");
  });
});

describe("administration's code", () => {
  beforeEach(() => { vi.useRealTimers(); vi.resetModules(); });

  it("renders in the same pass once loaded, with no empty frame", async () => {
    vi.doMock("./admin/AdminWorkspace", () => ({ default: () => <main id="admin" /> }));
    const { Suspense } = await import("react");
    const code = await import("./adminWorkspaceCode");
    await code.loadAdminWorkspace();
    const { flushSync } = await import("react-dom");
    const Admin = code.AdminWorkspace as unknown as React.ComponentType;
    act(() => { flushSync(() => root.render(<Suspense fallback={<i id="waiting" />}><Admin /></Suspense>)); });
    expect(host.querySelector("#admin")).not.toBeNull();
    expect(host.querySelector("#waiting")).toBeNull();
  });

  it("stops waiting for a load that was already under way", async () => {
    vi.doMock("./admin/AdminWorkspace", () => ({ default: () => null }));
    const code = await import("./adminWorkspaceCode");
    const { flushSync } = await import("react-dom");
    const Probe = () => <p>{code.useAdminWorkspaceReady(true) ? "settled" : "waiting"}</p>;
    // Outside act, so rendering and effects run on their own timing.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      const load = code.loadAdminWorkspace();
      flushSync(() => root.render(<Probe />));
      await load;
      await vi.waitFor(() => expect(host.textContent).toBe("settled"));
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = true;
    }
  });

  it("stops waiting when the code cannot load, so the error can surface", async () => {
    vi.doMock("./admin/AdminWorkspace", () => { throw new Error("missing chunk"); });
    const code = await import("./adminWorkspaceCode");
    const Probe = () => <p>{code.useAdminWorkspaceReady(true) ? "settled" : "waiting"}</p>;
    await act(async () => root.render(<Probe />));
    await vi.waitFor(() => expect(host.textContent).toBe("settled"));
  });
});
