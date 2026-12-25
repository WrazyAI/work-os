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
  const [dueDate, setDueDate] = useState("");
  return <TaskComposerModal dueDate={dueDate} onDueDate={setDueDate}
    busy={false} title={title} description={description} assignees={assignees}
    options={[{ id: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" }, { id: "person-2", displayName: "Alex Rivera", email: null }]}
    optionsLoading={false}
    onTitle={setTitle} onDescription={setDescription}
    onToggleAssignee={(id) => setAssignees((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
    onClose={onClose} onSubmit={vi.fn()}
  />;
}

describe("task docket modals", () => {
  it("shows the due date a new task will be saved with, and lets the person change it", () => {
    const onDueDate = vi.fn();
    const props = { busy: false, title: "Brief", description: "", assignees: [], options: [], optionsLoading: false, today: "2026-12-24", onDueDate,
      onTitle: vi.fn(), onDescription: vi.fn(), onToggleAssignee: vi.fn(), onClose: vi.fn(), onSubmit: vi.fn() };
    act(() => root.render(<TaskComposerModal {...props} dueDate="" />));
    const field = document.querySelector<HTMLElement>(".task-draft-due")!;
    expect(field.textContent).toContain("No due date");
    act(() => { field.querySelector<HTMLButtonElement>(".task-draft-date")!.click(); });
    const day = document.querySelector<HTMLButtonElement>('.paper-datepicker button[aria-label*="December 28, 2026"]')!;
    act(() => day.click());
    expect(onDueDate).toHaveBeenCalledWith("2026-12-28");
    act(() => root.render(<TaskComposerModal {...props} dueDate="2026-12-28" />));
    expect(document.querySelector(".task-draft-due")!.textContent).toContain("Dec 28");
  });

  it("submits a new task from the title with Enter", () => {
    const onSubmit = vi.fn();
    const onTitle = vi.fn();
    renderComposer({ title: "Draft launch brief", onSubmit, onTitle });
    const input = document.querySelector<HTMLTextAreaElement>(".task-draft-title")!;
    act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("guards a dirty draft before closing and lets the person keep editing", () => {
    const onClose = vi.fn();
    act(() => root.render(<ComposerHarness onClose={onClose} />));
    const input = document.querySelector<HTMLTextAreaElement>(".task-draft-title")!;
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

  it("closes only the calendar when Escape is pressed over it with a draft typed", async () => {
    act(() => root.render(<ComposerHarness onClose={vi.fn()} />));
    act(() => setInputValue(document.querySelector<HTMLTextAreaElement>(".task-draft-title")!, "Keep me"));
    act(() => { document.querySelector<HTMLButtonElement>(".task-draft-date")!.click(); });
    const escape = () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await new Promise((done) => setTimeout(done, 160)); });
    await escape();
    expect(document.querySelector(".paper-datepicker")).toBeNull();
    expect(document.querySelector(".task-discard-note")).toBeNull();
    await escape();
    expect(document.querySelector(".task-discard-note")).not.toBeNull();
  });

  it("intercepts Escape while dirty so a keystroke never drops typed work", () => {
    const onClose = vi.fn();
    const bubble = vi.fn();
    act(() => root.render(<ComposerHarness onClose={onClose} />));
    document.addEventListener("keydown", bubble);
    try {
      const input = document.querySelector<HTMLTextAreaElement>(".task-draft-title")!;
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

  it("keeps Enter for new lines in the notes and submits them with Ctrl or Cmd", () => {
    const onSubmit = vi.fn();
    renderComposer({ title: "Draft launch brief", onSubmit, onTitle: () => undefined });
    const notes = document.querySelector<HTMLTextAreaElement>(".task-draft-notes")!;
    act(() => { notes.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onSubmit).not.toHaveBeenCalled();
    act(() => { notes.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); });
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("never creates the task from the people search or the discard question", () => {
    const onSubmit = vi.fn();
    renderComposer({ title: "Draft launch brief", onSubmit, onTitle: () => undefined });
    const modal = document.querySelector<HTMLElement>(".task-draft-modal")!;
    for (const control of modal.querySelectorAll<HTMLElement>("button")) {
      act(() => { control.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); });
    }
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps a pasted multi-line title on one line of text", () => {
    const onTitle = vi.fn();
    renderComposer({ title: "", onSubmit: () => undefined, onTitle });
    act(() => setInputValue(document.querySelector<HTMLTextAreaElement>(".task-draft-title")!, "Draft launch\n  brief"));
    expect(onTitle).toHaveBeenCalledWith("Draft launch brief");
  });

  it("shows assignees as names and opens the people list only on request", () => {
    act(() => root.render(<ComposerHarness onClose={() => undefined} />));
    expect(document.querySelectorAll(".task-draft-option")).toHaveLength(0);
    expect(document.querySelector(".task-draft-unassigned")?.textContent).toBe("No one yet");
    const add = document.querySelector<HTMLButtonElement>(".task-draft-add")!;
    expect(add.getAttribute("aria-expanded")).toBe("false");
    act(() => add.click());
    expect(add.getAttribute("aria-expanded")).toBe("true");
    const options = [...document.querySelectorAll<HTMLElement>(".task-draft-option")];
    expect(options.map((option) => option.textContent)).toEqual(["Dana Whitfielddana@example.com", "Alex Rivera"]);
    act(() => options[0]!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(document.querySelector(".task-draft-chip")?.textContent).toContain("DWDana Whitfield");
    act(() => document.querySelector<HTMLButtonElement>('button[aria-label="Remove Dana Whitfield"]')!.click());
    expect(document.querySelector(".task-draft-chip")).toBeNull();
    expect(document.activeElement).toBe(add);
  });

  it("steps back from the people list with Escape before touching the draft", () => {
    const onClose = vi.fn();
    act(() => root.render(<ComposerHarness onClose={onClose} />));
    const add = document.querySelector<HTMLButtonElement>(".task-draft-add")!;
    act(() => add.click());
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(document.querySelector(".task-draft-picker")).toBeNull();
    expect(document.activeElement).toBe(add);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector(".task-discard-note")).toBeNull();
  });

  it("filters people by name or email, says when nobody matches, and clears without dropping focus", () => {
    const onSubmit = vi.fn();
    const people = [
      { id: "p-1", displayName: "Dana Whitfield", email: "dana@example.com" },
      { id: "p-2", displayName: "Alex Rivera", email: "alex@example.com" },
      { id: "p-3", displayName: "Priya Raman", email: null },
      { id: "p-4", displayName: "Sofia Diaz", email: null },
      { id: "p-5", displayName: "Owen Hill", email: null },
      { id: "p-6", displayName: "eli@example.com", email: "eli@example.com" },
    ];
    act(() => root.render(<TaskComposerModal dueDate="" onDueDate={vi.fn()}
      busy={false} title="Draft launch brief" description="" assignees={["p-1"]}
      options={people} optionsLoading={false}
      onTitle={() => undefined} onDescription={() => undefined} onToggleAssignee={() => undefined}
      onClose={() => undefined} onSubmit={onSubmit}
    />));
    act(() => document.querySelector<HTMLButtonElement>(".task-draft-add")!.click());
    const names = () => [...document.querySelectorAll(".task-draft-option")].map((option) => option.textContent);
    const search = document.querySelector<HTMLInputElement>(".task-draft-search input")!;
    expect(document.activeElement).toBe(search);
    // Someone known only by email is listed once, not twice.
    expect(names()).toContain("eli@example.com");
    act(() => setInputValue(search, "priya"));
    expect(names()).toEqual(["Priya Raman"]);
    act(() => { search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onSubmit).not.toHaveBeenCalled();
    act(() => setInputValue(search, "zzz"));
    expect(document.querySelector('.task-draft-options [role="status"]')?.textContent).toBe("No one matches “zzz”.");
    act(() => document.querySelector<HTMLButtonElement>('button[aria-label="Clear search"]')!.click());
    expect(names()).toHaveLength(6);
    expect(document.activeElement).toBe(search);
  });

  it("shows loading and empty-people states beside the assignees", () => {
    act(() => root.render(<TaskComposerModal dueDate="" onDueDate={vi.fn()}
      busy={false} title="" description="" assignees={[]} options={[]} optionsLoading
      onTitle={() => undefined} onDescription={() => undefined} onToggleAssignee={() => undefined}
      onClose={() => undefined} onSubmit={() => undefined}
    />));
    expect(document.querySelectorAll(".task-draft-chip-skeleton")).toHaveLength(1);
    expect(document.querySelector(".task-draft-add")).toBeNull();
    act(() => root.render(<TaskComposerModal dueDate="" onDueDate={vi.fn()}
      busy={false} title="" description="" assignees={[]} options={[]} optionsLoading={false}
      onTitle={() => undefined} onDescription={() => undefined} onToggleAssignee={() => undefined}
      onClose={() => undefined} onSubmit={() => undefined}
    />));
    expect(document.querySelector(".task-draft-empty")?.textContent).toContain("No active organization members were found.");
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
  act(() => root.render(<TaskComposerModal dueDate="" onDueDate={vi.fn()}
    busy={false} title={title} description="" assignees={[]}
    options={[{ id: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" }]} optionsLoading={false}
    onTitle={onTitle} onDescription={() => undefined} onToggleAssignee={() => undefined}
    onClose={() => undefined} onSubmit={onSubmit}
  />));
}
