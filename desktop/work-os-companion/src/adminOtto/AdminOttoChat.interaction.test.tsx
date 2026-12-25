// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AdminOttoChat } from "./AdminOttoChat";
import { fixtureInboxPage } from "./fixtures";

const scope = { userId: "actor", organizationId: "org", mode: "admin" as const };
const transport = { inbox: async () => fixtureInboxPage({ count: 0, total: 0, nextCursor: null }) };
let host: HTMLDivElement;
let opener: HTMLButtonElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  opener = document.body.appendChild(document.createElement("button"));
  opener.focus();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); opener.remove(); vi.unstubAllGlobals(); });

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 40)); });
const show = async (props: Partial<Parameters<typeof AdminOttoChat>[0]> = {}) => {
  await act(async () => root.render(<AdminOttoChat scope={scope} conversationId={null} onOpenRecord={() => undefined} onListen={() => undefined} transport={transport as never} {...props} />));
  await settle();
};
const field = () => host.querySelector<HTMLTextAreaElement>(".admin-otto-composer textarea");

it("puts the cursor in the message box when Ask Otto opens, and returns it on close", async () => {
  await show();
  expect(document.activeElement).toBe(field());
  await act(async () => root.render(null));
  expect(document.activeElement).toBe(opener);
});

it("moves to the message box when Ask Otto is pressed with the chat already open", async () => {
  await show({ tabRequest: { tab: "chat", token: 1 } });
  opener.focus();
  await show({ tabRequest: { tab: "chat", token: 2 } });
  expect(document.activeElement).toBe(field());
});

it("never takes the cursor from a field someone is typing in", async () => {
  const note = document.body.appendChild(document.createElement("textarea"));
  note.focus();
  await show();
  expect(document.activeElement).toBe(note);
  note.remove();
});

it("leaves focus alone when it opens on Recaps", async () => {
  await show({ initialTab: "recaps" });
  expect(document.activeElement).toBe(opener);
});

it("closes with Escape from the message box", async () => {
  const onClose = vi.fn();
  await show({ onClose });
  act(() => { field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  expect(onClose).toHaveBeenCalledOnce();
});
