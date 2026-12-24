// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvatarThinking } from "../AvatarThinking";
import { ChatTurn } from "./ChatTurn";

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const marks = () => [...host.querySelectorAll(".studio-otto")];
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("moves only the mouth of the reply being revealed, then goes still", () => {
  const settled = vi.fn();
  act(() => root.render(<>
    <ChatTurn role="assistant" text="An earlier answer." />
    <ChatTurn role="assistant" text="Here is the new answer." stream onSettled={settled} />
  </>));
  expect(marks().map((mark) => mark.getAttribute("data-live"))).toEqual([null, "true"]);
  expect(host.querySelectorAll(".studio-speak-mouth")).toHaveLength(1);
  act(() => vi.advanceTimersByTime(20_000));
  expect(settled).toHaveBeenCalledTimes(1);
  expect(marks().every((mark) => !mark.hasAttribute("data-live"))).toBe(true);
  expect(host.querySelector(".studio-speak-mouth")).toBeNull();
});

it("thinks while work is in flight and leaves only the line behind", () => {
  const stages = [{ label: "Reading" }];
  act(() => root.render(<AvatarThinking stages={stages} active={0} startedAt={Date.now()} />));
  expect(marks()[0].getAttribute("data-live")).toBe("true");
  act(() => root.render(<AvatarThinking stages={stages} active={-1} startedAt={0} settledMs={900} />));
  expect(marks()).toHaveLength(0);
  expect(host.textContent).toContain("Thought");
});
