// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NotificationProvider, useNotifications } from "./NotificationFlyouts";

let api: ReturnType<typeof useNotifications>;
let host: HTMLDivElement;
let root: Root;
const Grab = () => { api = useNotifications(); return null; };
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const titles = () => [...host.querySelectorAll(".notification-flyout strong")].map((node) => node.textContent);

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<NotificationProvider><Grab /></NotificationProvider>));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("counts a receipt down while it waits behind Show more", async () => {
  await act(async () => {
    for (const key of ["a", "b", "c"]) api.persistent(key, "Waiting.", `Notice ${key}`);
    api.success("One.", "First");
    api.success("Two.", "Second");
  });
  expect(titles()).toEqual(["Second", "Notice c", "Notice b", "Notice a"]);
  await wait(6_100);
  expect(titles()).toEqual(["Notice c", "Notice b", "Notice a"]);
});

it("pauses the countdown while the pointer is over the cards", async () => {
  await act(async () => { api.success("One.", "First"); });
  await wait(4_000);
  const list = host.querySelector(".notification-list")!;
  await act(async () => { list.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
  await wait(20_000);
  expect(titles()).toEqual(["First"]);
  await act(async () => { list.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })); });
  await wait(1_900);
  expect(titles()).toEqual(["First"]);
  await wait(200);
  expect(titles()).toEqual([]);
});

const openDialog = async (className = "task-modal") => {
  const dialog = document.createElement("section");
  dialog.className = className;
  dialog.setAttribute("aria-modal", "true");
  await act(async () => { document.body.append(dialog); await vi.advanceTimersByTimeAsync(0); });
  return async () => { await act(async () => { dialog.remove(); await vi.advanceTimersByTimeAsync(0); }); };
};

it("holds cards while a dialog is open, then gives each its full time", async () => {
  await act(async () => { api.success("One.", "Before"); });
  await wait(2_000);
  const close = await openDialog();
  await act(async () => { api.info("Two.", "During"); });
  expect(titles()).toEqual([]);
  await wait(30_000);
  await close();
  expect(titles()).toEqual(["During", "Before"]);
  await wait(4_100);
  expect(titles()).toEqual(["During"]);
  await wait(3_000);
  expect(titles()).toEqual([]);
});

it("still shows a failure that happens inside the dialog, clear of its buttons", async () => {
  await act(async () => { api.error("Old.", "Earlier failure"); });
  const close = await openDialog();
  await act(async () => { api.error("The task could not be added.", "Not saved"); });
  expect(titles()).toEqual(["Not saved"]);
  expect(host.querySelector(".notification-flyouts")!.getAttribute("data-over-dialog")).toBe("true");
  await close();
  expect(titles()).toEqual(["Not saved", "Earlier failure"]);
  expect(host.querySelector(".notification-flyouts")!.hasAttribute("data-over-dialog")).toBe(false);
});

it.each(["work-os-side-panel", "admin-drawer"])("leaves cards showing beside a %s", async (panel) => {
  const close = await openDialog(panel);
  await act(async () => { api.success("One.", "First"); });
  expect(titles()).toEqual(["First"]);
  await close();
});

it("keeps every card back while setup or a welcome covers the page, then shows it in full", async () => {
  const stage = document.body.appendChild(document.createElement("div"));
  const cover = (on: boolean) => act(async () => { if (on) stage.dataset.welcome = "setup"; else delete stage.dataset.welcome; await vi.advanceTimersByTimeAsync(0); });
  await cover(true);
  await act(async () => { api.info("One.", "Otto", { label: "Review", onClick: () => {} }); api.error("Two.", "Failed"); });
  await wait(30_000);
  expect(titles()).toEqual([]); expect(host.querySelectorAll(".notification-flyouts button")).toHaveLength(0);
  await cover(false);
  expect(titles()).toEqual(["Otto", "Failed"]);
  await wait(9_900); expect(titles()).toEqual(["Otto", "Failed"]);
  await wait(200); expect(titles()).toEqual(["Failed"]);
  stage.remove();
});
