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
