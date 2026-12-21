// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { PaperTaskTicket } from "./PaperTaskTicket";

it("browses in both directions and sends actions to the displayed task", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const today = "2026-08-21";
  const first = { id: "a", title: "Verify release", due_date: today };
  const second = { id: "b", title: "Collect feedback", due_date: "2026-08-20" };
  const props = { today, queue: [first, second], select: vi.fn(), open: vi.fn(), complete: vi.fn(), togglePin: vi.fn(), add: vi.fn() };
  const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
  try {
    act(() => root.render(<PaperTaskTicket {...props} current={second} pinned />));
    expect(host.textContent).toContain("Overdue");
    click('[aria-label="Next task"]');
    click('[aria-label="Previous task"]');
    expect(props.select.mock.calls).toEqual([[first], [first]]);
    click(".paper-title");
    click(".paper-tick");
    click('[aria-label="Unpin task"]');
    expect(props.open).toHaveBeenCalledWith(second);
    expect(props.complete).toHaveBeenCalledWith(second);
    expect(props.togglePin).toHaveBeenCalledOnce();
    act(() => root.render(<PaperTaskTicket {...props} queue={[]} pinned={false} />));
    expect(host.querySelector(".paper-tick")).toBeNull();
    click(".paper-title");
    expect(props.add).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
