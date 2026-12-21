// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TaskComposerModal, TaskEditModal } from "./taskSurfaces";

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.querySelectorAll(".task-modal-backdrop").forEach((node) => node.remove());
  vi.unstubAllGlobals();
});

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function ComposerHarness({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);
  return <TaskComposerModal
    busy={false} title={title} description={description} assignees={assignees}
    options={[{ id: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" }, { id: "person-2", displayName: "Alex Rivera", email: null }]}
    optionsLoading={false}
    onTitle={setTitle} onDescription={setDescription}
    onToggleAssignee={(id) => setAssignees((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
    onClose={onClose} onSubmit={vi.fn()}
  />;
}

describe("task docket modals", () => {
  it("submits a new task from the outcome field with Enter", () => {
    const onSubmit = vi.fn();
    const onTitle = vi.fn();
    renderComposer({ title: "Draft launch brief", onSubmit, onTitle });
    const input = document.querySelector<HTMLInputElement>(".docket-title-field input")!;
    act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onSubmit).toHaveBeenCalledOnce();
    const search = document.querySelector<HTMLInputElement>("input.task-person-search");
    expect(search).toBeNull();
  });

  it("guards a dirty draft before closing and lets the person keep editing", () => {
    const onClose = vi.fn();
    act(() => root.render(<ComposerHarness onClose={onClose} />));
    const input = document.querySelector<HTMLInputElement>(".docket-title-field input")!;
    act(() => setInputValue(input, "Draft launch brief"));
    const close = document.querySelector<HTMLButtonElement>('button[aria-label="Close task composer"]')!;
    act(() => close.click());
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector(".task-discard-note")?.textContent).toContain("Discard this task draft?");
    // A repeated close request keeps the confirmation open; only Discard closes.
    act(() => close.click());
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector(".task-discard-note")?.textContent).toContain("Discard this task draft?");
    const keep = [...document.querySelectorAll<HTMLButtonElement>(".task-modal > footer button")].find((button) => button.textContent === "Keep editing")!;
    act(() => keep.click());
    expect(document.querySelector(".task-discard-note")).toBeNull();
    act(() => close.click());
    const discard = [...document.querySelectorAll<HTMLButtonElement>(".task-modal > footer button")].find((button) => button.textContent === "Discard draft")!;
    act(() => discard.click());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("intercepts Escape while dirty so a keystroke never drops typed work", () => {
    const onClose = vi.fn();
    const bubble = vi.fn();
    act(() => root.render(<ComposerHarness onClose={onClose} />));
    document.addEventListener("keydown", bubble);
    try {
      const input = document.querySelector<HTMLInputElement>(".docket-title-field input")!;
      act(() => setInputValue(input, "Keep me"));
      const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      act(() => { input.dispatchEvent(event); });
      expect(event.defaultPrevented).toBe(true);
      expect(bubble).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(document.querySelector(".task-discard-note")?.textContent).toContain("Discard this task draft?");
      act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
      expect(document.querySelector(".task-discard-note")).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", bubble);
    }
  });

  it("opens the composer as one routing sheet with initialed people and no filler role copy", () => {
    act(() => root.render(<ComposerHarness onClose={() => undefined} />));
    const options = [...document.querySelectorAll<HTMLElement>(".assignee-option")];
    expect(options).toHaveLength(2);
    expect(options[0]!.textContent).toContain("DW");
    expect(options[0]!.textContent).toContain("dana@example.com");
    expect(options[1]!.textContent).toContain("AR");
    expect(options[1]!.textContent).not.toContain("Organization member");
    act(() => options[0]!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(options[0]!.className).toContain("selected");
    expect(options[0]!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
  });

  it("filters people by name or email, keeps the selection count, and clears without dropping focus", () => {
    const onSubmit = vi.fn();
    const people = [
      { id: "p-1", displayName: "Dana Whitfield", email: "dana@example.com" },
      { id: "p-2", displayName: "Alex Rivera", email: "alex@example.com" },
      { id: "p-3", displayName: "Priya Raman", email: null },
      { id: "p-4", displayName: "Sofia Diaz", email: null },
      { id: "p-5", displayName: "Owen Hill", email: null },
      { id: "p-6", displayName: "Eli Martin", email: null },
    ];
    act(() => root.render(<TaskComposerModal
      busy={false} title="Draft launch brief" description="" assignees={["p-1"]}
      options={people} optionsLoading={false}
      onTitle={() => undefined} onDescription={() => undefined} onToggleAssignee={() => undefined}
      onClose={() => undefined} onSubmit={onSubmit}
    />));
    const search = document.querySelector<HTMLInputElement>("input.task-person-search")!;
    act(() => setInputValue(search, "priya"));
    expect([...document.querySelectorAll(".assignee-option")].map((option) => option.textContent)).toEqual(["PRPriya Raman"]);
    expect(document.querySelector(".docket-routing-title em")?.textContent).toBe("1 selected");
    act(() => { search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onSubmit).not.toHaveBeenCalled();
    act(() => document.querySelector<HTMLButtonElement>('.docket-person-search button[aria-label="Clear assignee search"]')!.click());
    expect(document.querySelectorAll(".assignee-option")).toHaveLength(6);
    expect(search.value).toBe("");
    expect(document.activeElement).toBe(search);
    act(() => setInputValue(search, "zzz"));
    expect(document.querySelector(".assignee-empty")?.textContent).toBe("No matching people.");
  });

  it("shows loading and empty-people states inside the routing register", () => {
    act(() => root.render(<TaskComposerModal
      busy={false} title="" description="" assignees={[]} options={[]} optionsLoading
      onTitle={() => undefined} onDescription={() => undefined} onToggleAssignee={() => undefined}
      onClose={() => undefined} onSubmit={() => undefined}
    />));
    expect(document.querySelectorAll(".skeleton-assignee")).toHaveLength(4);
    expect(document.querySelector(".task-person-search")).toBeNull();
    act(() => root.render(<TaskComposerModal
      busy={false} title="" description="" assignees={[]} options={[]} optionsLoading={false}
      onTitle={() => undefined} onDescription={() => undefined} onToggleAssignee={() => undefined}
      onClose={() => undefined} onSubmit={() => undefined}
    />));
    expect(document.querySelector(".docket-empty")?.textContent).toContain("No active organization members were found.");
  });

  it("renders the edit docket as a single column for subtasks and a schedule leaf for tasks", () => {
    act(() => root.render(<TaskEditModal kind="subtask" title="Trim copy" description="" busy={false} onTitle={() => undefined} onDescription={() => undefined} onClose={() => undefined} onSubmit={() => undefined} />));
    expect(document.querySelector(".task-edit-modal")?.className).toContain("is-single");
    expect(document.querySelector(".docket-schedule")).toBeNull();
    act(() => root.render(<TaskEditModal kind="task" title="Ship drawer" description="Copy" dueDate="" busy={false} onTitle={() => undefined} onDescription={() => undefined} onDueDate={() => undefined} onClose={() => undefined} onSubmit={() => undefined} />));
    expect(document.querySelector(".docket-schedule .due-leaf is-empty, .docket-schedule .due-leaf.is-empty")).toBeTruthy();
  });
});

function renderComposer({ title, onSubmit, onTitle }: { title: string; onSubmit: () => void; onTitle: (value: string) => void }) {
  act(() => root.render(<TaskComposerModal
    busy={false} title={title} description="" assignees={[]}
    options={[{ id: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" }]} optionsLoading={false}
    onTitle={onTitle} onDescription={() => undefined} onToggleAssignee={() => undefined}
    onClose={() => undefined} onSubmit={onSubmit}
  />));
}
