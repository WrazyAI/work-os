// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProfileSettings } from "./ProfileSettings";
import { profileSettingsFixture } from "./ProfileSettings.fixture";

let host: HTMLElement;
let root: Root;
const onSave = vi.fn(async () => undefined as never);
const onNotify = vi.fn();
const onDirtyChange = vi.fn();

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<ProfileSettings data={profileSettingsFixture} onSave={onSave} onNotify={onNotify} onDirtyChange={onDirtyChange} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const tab = (id: string) => host.querySelector<HTMLButtonElement>(`#profile-panel-${id}-tab`)!;
const panel = (id: string) => host.querySelector<HTMLElement>(`#profile-panel-${id}`)!;
const name = () => host.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
const enterName = async (value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name(), value);
  name().dispatchEvent(new Event("input", { bubbles: true }));
});

it("shows one section at a time and carries the draft between them", async () => {
  expect(panel("identity").hidden).toBe(false);
  expect(panel("work").hidden).toBe(true);
  await enterName("Jamie M.");
  await act(async () => tab("work").click());
  expect(panel("identity").hidden).toBe(true);
  expect(tab("work").getAttribute("aria-selected")).toBe("true");
  expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  expect(onSave).not.toHaveBeenCalled();
  await act(async () => { tab("work").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })); await new Promise(requestAnimationFrame); });
  expect(panel("identity").hidden).toBe(false);
  expect(document.activeElement).toBe(tab("identity"));
  expect(name().value).toBe("Jamie M.");
});

it("opens the section that blocks a save and keeps what was typed", async () => {
  await enterName("");
  await act(async () => tab("privacy").click());
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  expect(onSave).not.toHaveBeenCalled();
  expect(panel("identity").hidden).toBe(false);
  expect(document.activeElement).toBe(name());
  expect(host.querySelector(".profile-save-state")!.textContent).toContain("Add a display name before saving.");
});

it("opens the hidden section that holds an unfinished time instead of failing silently", async () => {
  await enterName("Jamie M.");
  const starts = panel("workday").querySelector<HTMLInputElement>('input[aria-label="Shift starts"]')!;
  // A half-typed time reports bad input; the test DOM cannot type one.
  Object.defineProperty(starts, "validity", { configurable: true, value: { valid: false, badInput: true } });
  Object.defineProperty(starts, "willValidate", { configurable: true, value: true });
  expect(host.querySelector("form")!.noValidate || host.querySelector("form")!.hasAttribute("novalidate")).toBe(true);
  expect(panel("workday").hidden).toBe(true);
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  expect(onSave).not.toHaveBeenCalled();
  expect(panel("workday").hidden).toBe(false);
  expect(document.activeElement).toBe(starts);
  expect(host.querySelector(".profile-save-state")!.textContent).toContain("Shift starts");
  expect(name().value).toBe("Jamie M.");
});

it("keeps the draft and says why when the server refuses the save", async () => {
  onSave.mockRejectedValueOnce(new Error("Could not reach Work OS."));
  await enterName("Jamie M.");
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(name().value).toBe("Jamie M.");
  expect(host.querySelector(".profile-save-state")!.textContent).toBe("Could not reach Work OS.");
  expect(host.textContent).not.toContain("Profile saved");
});
