import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { taskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { TaskDetailsModal, TaskEditModal, TaskEditModalForm, toggleAssigneeIds } from "./taskSurfaces";

const noop = () => undefined;

/** Every subtask carries its own capability payload from the server; these
 *  fixtures compute them with the same pure helper the API uses. */
const subtaskOwner = (subtask: Record<string, any>, overrides: Record<string, any> = {}, capabilities?: Record<string, any>) => {
  const task = {
    completed: false,
    due_date: "2026-09-29",
    assignee_person_ids: ["person-1"],
    assigned_by_person_id: "person-1",
    ...subtask,
    ...overrides,
  };
  return { ...task, capabilities: capabilities ?? taskCapabilities(task, { role: "employee", personId: "person-1" }, "2026-09-29") };
};

const details = {
  task: { id: "task-1", provider: "local", title: "Ship the drawer", description: "Detail copy", completed: false },
  subtasks: [
    subtaskOwner({ id: "sub-1", provider_task_id: "sub-1", title: "Wire the editor", description: "Open the modal", completed: false }),
    subtaskOwner({ id: "sub-2", provider_task_id: "sub-2", title: "Trim the copy", description: "", completed: true }),
  ],
  moveTargets: [{ id: "task-2", title: "Other task" }],
  subtaskSync: { tasks: 2, syncedAt: "2026-09-29T09:00:00Z", error: null },
};

const base = {
  details,
  loadEvidence: async () => new Blob([]),
  loading: false,
  readOnly: false,
  currentDate: "2026-09-29",
  busy: false,
  subtaskTitle: "",
  subtaskDescription: "",
  subtaskMenuId: null,
  moveMenuId: null,
  onSubtaskTitle: noop,
  onSubtaskDescription: noop,
  onSubtaskMenu: noop,
  onMoveMenu: noop,
  onSubtaskCreate: noop,
  onEditTask: noop,
  onCompleteTask: noop,
  onMoveSubtask: noop,
  onToggleSubtask: noop,
  onArchiveSubtask: noop,
  onDeleteSubtask: noop,
  onClose: noop,
};

describe("TaskDetailsModal subtask actions", () => {
  it("offers a completed filter only when the drawer has finished subtasks", () => {
    expect(renderToStaticMarkup(createElement(TaskDetailsModal, base))).toContain("Hide completed");
    expect(renderToStaticMarkup(createElement(TaskDetailsModal, { ...base,
      details: { ...details, subtasks: [details.subtasks[0]] },
    }))).not.toContain("Hide completed");
  });

  it("makes each subtask title the edit affordance", () => {
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, { ...base }));
    expect(markup).toContain('class="task-detail-subtask-title"');
    expect(markup).toContain('aria-label="Edit Wire the editor"');
    expect(markup).toContain('title="Edit subtask"');
  });

  it("keeps the historical read-only view free of edit affordances", () => {
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, { ...base, readOnly: true }));
    expect(markup).not.toContain("task-detail-subtask-title");
    expect(markup).toContain("Wire the editor");
  });

  it("frames the drawer header as a printed folio with an inline action pair", () => {
    const bare = renderToStaticMarkup(createElement(TaskDetailsModal, base));
    expect(bare).toContain('class="task-detail-masthead"');
    expect(bare).toContain('class="task-detail-barcode"');
    expect(bare).toContain('<p class="task-detail-location">Task</p>');
    expect(bare).toContain('class="task-detail-header-actions"');
    const located = renderToStaticMarkup(createElement(TaskDetailsModal, {
      ...base,
      details: { ...details, task: { ...details.task, project: { name: "August release" } } },
    }));
    expect(located).toContain('<p class="task-detail-location">August release</p>');
  });

  it("renders the open subtask menu with edit and delete actions", () => {
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, { ...base, subtaskMenuId: "sub-1" }));
    expect(markup).toContain("Edit");
    expect(markup).toContain("Delete permanently");
    expect(markup).toContain("Move to");
    expect(markup).toContain("Archive");
  });

  it("gates an assignee subtask to its completion control only", () => {
    const assigneeDetails = {
      ...details,
      subtasks: [
        subtaskOwner({ id: "sub-1", provider_task_id: "sub-1", title: "Wire the editor", completed: false }, { assigned_by_person_id: "person-2" }),
        subtaskOwner({ id: "sub-2", provider_task_id: "sub-2", title: "Trim the copy", completed: true }, { assigned_by_person_id: "person-2" }),
      ],
    };
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, { ...base, details: assigneeDetails, subtaskMenuId: "sub-1" }));
    const openCheck = markup.match(/<button[^>]*aria-label="Complete Wire the editor"[^>]*>/)?.[0] ?? "";
    const reopenCheck = markup.match(/<button[^>]*aria-label="Reopen Trim the copy"[^>]*>/)?.[0] ?? "";
    expect(openCheck).toContain("task-detail-subtask-check");
    expect(openCheck).not.toContain("disabled");
    expect(reopenCheck).toContain("task-detail-subtask-check");
    expect(reopenCheck).not.toContain("disabled");
    // No title edit affordance and no overflow menu: every management action
    // belongs to the assigner, not the assignee.
    expect(markup).not.toContain("task-detail-subtask-title");
    expect(markup).not.toContain('aria-label="Actions for Wire the editor"');
    expect(markup).not.toContain("Move to");
    expect(markup).not.toContain("Delete permanently");
    expect(markup).not.toContain("Archive <small>reversible</small>");
  });

  it("gates each subtask menu item by its own capability", () => {
    const editOnly = subtaskOwner(
      { id: "sub-1", provider_task_id: "sub-1", title: "Wire the editor", completed: false },
      {},
      {
        canEdit: true, canArchive: false, canDelete: false, canAssign: false,
        canComplete: true, canReopen: false, canChangeStatus: true, canMove: false,
        statusLocked: false, overdue: false,
      },
    );
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, {
      ...base,
      details: { ...details, subtasks: [editOnly] },
      subtaskMenuId: "sub-1",
    }));
    expect(markup).toContain("Mark subtask done");
    expect(markup).toContain("Edit</button>");
    expect(markup).not.toContain("Move to");
    expect(markup).not.toContain("Delete permanently");
    expect(markup).not.toContain("Archive <small>reversible</small>");
  });

  it("says why a subtask checkbox the capabilities disable is inert", () => {
    const viewerSubtask = subtaskOwner(
      { id: "sub-1", provider_task_id: "sub-1", title: "Wire the editor", completed: false },
      {},
      {
        canEdit: false, canArchive: false, canDelete: false, canAssign: false,
        canComplete: false, canReopen: false, canChangeStatus: false, canMove: false,
        statusLocked: false, overdue: false,
      },
    );
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, {
      ...base,
      details: { ...details, subtasks: [viewerSubtask] },
    }));
    const check = markup.match(/<button[^>]*aria-label="Only this task[^>]*>/)?.[0] ?? "";
    expect(check).toContain("task-detail-subtask-check");
    expect(check).toContain("disabled");
    expect(check).toContain('title="Only this task');
    // An allowed subtask keeps the plain action label and no reason tooltip.
    const allowed = renderToStaticMarkup(createElement(TaskDetailsModal, { ...base }));
    const allowedCheck = allowed.match(/<button[^>]*aria-label="Complete Wire the editor"[^>]*>/)?.[0] ?? "";
    expect(allowedCheck).not.toContain("title=");
  });
  it("shows employee-attached completion evidence without claiming provider confirmation", () => {
    const markup = renderToStaticMarkup(createElement(TaskDetailsModal, {
      ...base,
      details: { ...details, task: { ...details.task, expected_outcome: "A signed verification record." } },
      completionEvidence: [{
        id: "evidence-1",
        title: "Ship the drawer — completion evidence",
        note: "Signed verification record.",
        fileName: "release-verification.pdf",
        contentType: "application/pdf",
        sizeBytes: 482112,
        createdAt: "2026-09-29T16:42:00.000Z",
        url: "/api/work-os/evidence/evidence-1/file",
      }],
      onAttachEvidence: noop,
      onDownloadEvidence: noop,
    }));
    expect(markup).toContain("Expected outcome");
    expect(markup).toContain("Completion evidence");
    expect(markup).toContain("Employee-attached");
    expect(markup).toContain("release-verification.pdf");
    expect(markup).toContain("Download release-verification.pdf");
    expect(markup).toContain("Attach evidence");
    expect(markup).not.toContain("Recorded");
  });
});

const TODAY = "2026-09-29";

/** Task payloads from the server carry per-row capabilities; these fixtures
 *  compute them with the same pure helper the API uses so the render assertions
 *  exercise the real permission matrix. */
const withCapabilities = (task: Record<string, any>, personId = "person-1") => ({
  ...task,
  capabilities: taskCapabilities(task, { role: "employee", personId }, TODAY),
});

const people = [
  { id: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" },
  { id: "person-2", displayName: "Alex Rivera", email: null },
];

const selfOwned = withCapabilities({
  id: "task-1", provider: "local", title: "Ship the drawer", description: "Detail copy",
  completed: false, due_date: TODAY, workflow_status: "pending",
  assignee_person_ids: ["person-1"], assigned_by_person_id: "person-1",
  assignees: [{ personId: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" }],
});

const assigneeOnly = withCapabilities({
  ...selfOwned,
  assignee_person_ids: ["person-1"], assigned_by_person_id: "person-2",
  assignees: [{ personId: "person-1", displayName: "Dana Whitfield", email: "dana@example.com" }],
});

const overdue = withCapabilities({ ...selfOwned, due_date: "2026-09-28" });

const drawerMarkup = (task: Record<string, any>, extra: Record<string, any> = {}) => renderToStaticMarkup(createElement(TaskDetailsModal, {
  ...base,
  details: { task, subtasks: [], moveTargets: [] },
  currentPersonId: "person-1",
  assignablePeople: people,
  onStatus: noop,
  onCompleteTask: noop,
  onArchive: noop,
  onDelete: noop,
  onAssign: noop,
  ...extra,
}));

/** The visible text of every `role="menuitem"` control in the markup. */
const menuItemLabels = (markup: string) => [...markup.matchAll(/role="menuitem"[^>]*>([\s\S]*?)<\/button>/g)]
  .map((match) => match[1]!.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** One menu item's whole button, so its disabled attribute is visible too. */
const menuItemTag = (markup: string, label: string) => [...markup.matchAll(/<button[^>]*role="menuitem"[^>]*>[\s\S]*?<\/button>/g)]
  .map((match) => match[0])
  .find((tag) => tag.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().startsWith(label)) ?? "";

const buttonTag = (markup: string, label: string) => markup.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? "";

/** The whole button, so its visible label is included. */
const buttonText = (markup: string, label: string) => (markup.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</button>`))?.[1] ?? "")
  .replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

describe("TaskDetailsModal lifecycle actions", () => {
  it("shows the current status on a control the assigner can use", () => {
    const markup = drawerMarkup(selfOwned);
    const trigger = buttonTag(markup, "Task status");
    expect(trigger).toContain('aria-haspopup="menu"');
    expect(trigger).not.toContain("disabled");
    expect(buttonText(markup, "Task status")).toBe("Pending");
  });

  it("lists both manual statuses in the status menu", () => {
    const labels = menuItemLabels(drawerMarkup(selfOwned, { initialMenu: "status" }));
    expect(labels).toEqual(expect.arrayContaining(["Pending", "In progress"]));
  });

  it("disables the status the task already holds", () => {
    const pending = drawerMarkup(selfOwned, { initialMenu: "status" });
    expect(menuItemTag(pending, "Pending")).toContain("disabled");
    expect(menuItemTag(pending, "In progress")).not.toContain("disabled");
    const inProgress = withCapabilities({ ...selfOwned, workflow_status: "in_progress" });
    const markup = drawerMarkup(inProgress, { initialMenu: "status" });
    expect(menuItemTag(markup, "In progress")).toContain("disabled");
    expect(menuItemTag(markup, "Pending")).not.toContain("disabled");
  });

  it("keeps archive and permanent delete in the drawer actions menu", () => {
    const markup = drawerMarkup(selfOwned, { initialMenu: "actions" });
    const labels = menuItemLabels(markup);
    expect(labels).toHaveLength(2);
    expect(labels[0]).toMatch(/^Archive task\b.*reversible/);
    expect(labels[1]).toBe("Delete task");
    // Edit has one home, the footer, so the menu never repeats it.
    expect(markup.match(/Edit task/g)).toHaveLength(1);
  });

  it("states each fact once, then subtasks, then evidence", () => {
    const markup = drawerMarkup({ ...selfOwned, priority: "high" });
    const terms = [...markup.matchAll(/<dt>([^<]*)<\/dt>/g)].map((match) => match[1]);
    expect(terms).toEqual(["Status", "Due", "Assignee", "Priority"]);
    expect(markup.indexOf("task-detail-properties")).toBeLessThan(markup.indexOf("task-detail-subtasks"));
  });

  it("keeps the subtask form closed until it is asked for", () => {
    const markup = drawerMarkup(selfOwned);
    expect(markup).toContain("<span>Add subtask</span></button>");
    expect(markup).not.toContain('aria-label="Subtask title"');
  });

  it("offers assignment with the current assignees and a full next set", () => {
    const markup = drawerMarkup(selfOwned, { initialMenu: "assignees" });
    expect(buttonTag(markup, "Change assignees")).toContain('aria-expanded="true"');
    expect(menuItemLabels(markup)).toEqual(expect.arrayContaining(["Dana Whitfield", "Alex Rivera", "Assign"]));
  });

  it("assigns by replacing the whole set", () => {
    expect(toggleAssigneeIds([], "person-2")).toEqual(["person-2"]);
    expect(toggleAssigneeIds(["person-1"], "person-2")).toEqual(["person-1", "person-2"]);
    expect(toggleAssigneeIds(["person-1", "person-2"], "person-1")).toEqual(["person-2"]);
  });

  it("keeps an assignee on completion and status without lifecycle controls", () => {
    const markup = drawerMarkup(assigneeOnly);
    expect(markup).toContain("Mark complete");
    expect(buttonTag(markup, "Task status")).not.toBe("");
    expect(markup).not.toContain("Edit task");
    expect(markup).not.toContain("Archive task");
    expect(markup).not.toContain("Delete task");
    expect(buttonTag(markup, "Change assignees")).toBe("");
  });

  it("locks the status control for an overdue task and names the fix", () => {
    const markup = drawerMarkup(overdue);
    expect(buttonTag(markup, "Task status")).toContain("disabled");
    expect(markup).toContain("Update the due date first");
    // The assigner can still reach the editor that moves the date.
    expect(markup).toContain("Edit task");
  });

  it("links the overdue note to its disabled status control", () => {
    const markup = drawerMarkup(overdue);
    const describedBy = buttonTag(markup, "Task status").match(/aria-describedby="([^"]+)"/)?.[1] ?? "";
    expect(describedBy).not.toBe("");
    const noteIndex = markup.indexOf(`id="${describedBy}"`);
    expect(noteIndex).toBeGreaterThan(-1);
    expect(markup.slice(noteIndex, noteIndex + 200)).toContain("Update the due date first");
  });

  it("locks assignment when a current assignee is outside the actor's scope", () => {
    const outsideScope = withCapabilities({
      ...selfOwned,
      assignee_person_ids: ["me", "gone"],
      assigned_by_person_id: "me",
      assignees: [{ personId: "me", displayName: "Me Person", email: null }],
    }, "me");
    const markup = drawerMarkup(outsideScope, {
      currentPersonId: "me",
      assignablePeople: [{ id: "me", displayName: "Me Person", email: null }],
    });
    expect(buttonTag(markup, "Change assignees")).toContain("disabled");
    expect(markup).toContain("This task has an assignee outside your assignment scope.");
    expect(markup).toContain("Another assignee");
  });

  it("names an out-of-scope assignee when the payload carries the identity", () => {
    const outsideScope = withCapabilities({
      ...selfOwned,
      assignee_person_ids: ["me", "gone"],
      assigned_by_person_id: "me",
      assignees: [
        { personId: "me", displayName: "Me Person", email: null },
        { personId: "gone", displayName: "Gone Person", email: null },
      ],
    }, "me");
    const markup = drawerMarkup(outsideScope, {
      currentPersonId: "me",
      assignablePeople: [{ id: "me", displayName: "Me Person", email: null }],
    });
    expect(buttonText(markup, "Change assignees")).toBe("Me Person, Gone Person");
  });

  it("stops claiming Today once the due date is cleared", () => {
    const markup = drawerMarkup({ ...selfOwned, due_date: null });
    expect(markup).toContain(">No date<");
    expect(markup).not.toContain(">Today<");
  });

  it("keeps the historical read-only drawer free of lifecycle actions", () => {
    const markup = drawerMarkup(selfOwned, { readOnly: true });
    expect(markup).not.toContain("Task status");
    expect(markup).not.toContain("Archive task");
    expect(markup).not.toContain("Delete task");
  });

  it("omits cached capabilities instead of guessing them", () => {
    const cached = { ...selfOwned } as Record<string, any>;
    delete cached.capabilities;
    const markup = drawerMarkup(cached);
    expect(markup).not.toContain("Task status");
    expect(markup).not.toContain("Mark complete");
  });
});

describe("TaskEditModal due date", () => {
  it("renders the calendar leaf for an editor with its accessible date trigger", () => {
    const markup = renderToStaticMarkup(createElement(TaskEditModal, {
      kind: "task", title: "Ship the drawer", description: "Detail copy", busy: false,
      dueDate: "2026-10-30", onTitle: noop, onDescription: noop, onDueDate: noop, onClose: noop, onSubmit: noop,
    }));
    expect(markup).toContain("Due date");
    expect(markup).toContain('aria-label="Due date"');
    expect(markup).toContain('class="due-leaf"');
    expect(markup).toContain('<span class="due-leaf-day">30</span>');
    expect(markup).toContain("Oct 2026");
    expect(markup).toContain("Clear");
    expect(markup).not.toContain('type="date"');
    expect(markup).not.toContain('aria-label="Due date" aria-haspopup="dialog" aria-expanded="false" title="Friday, October 30, 2026" disabled');
  });

  it("offers a dashed empty leaf and the clear control only when a date is set", () => {
    const empty = renderToStaticMarkup(createElement(TaskEditModal, {
      kind: "task", title: "Ship the drawer", description: "Detail copy", busy: false,
      dueDate: "", onTitle: noop, onDescription: noop, onDueDate: noop, onClose: noop, onSubmit: noop,
    }));
    expect(empty).toContain("due-leaf is-empty");
    expect(empty).toContain("No due date");
    expect(empty).not.toContain("due-clear");

    const body = TaskEditModalForm({
      kind: "task", title: "Ship the drawer", description: "Detail copy", dueDate: "2026-10-30", busy: false,
      onTitle: noop, onDescription: noop, onDueDate: vi.fn(),
    });
    const aside = (body.props.children as Array<{ props?: Record<string, any> }>)
      .find((child) => child?.props?.className === "docket-side");
    expect(aside).toBeTruthy();
  });

  it("passes the clear action through the editor's due-date handler", () => {
    const onDueDate = vi.fn();
    const tree = TaskEditModalForm({
      kind: "task", title: "Ship the drawer", description: "Detail copy", dueDate: "2026-10-30", busy: false,
      onTitle: noop, onDescription: noop, onDueDate,
    }) as unknown as { props: { children: Array<{ props: Record<string, any> }> } };
    const aside = tree.props.children.find((child) => child?.props?.className === "docket-side")!;
    const schedule = aside.props.children as { props: Record<string, any> };
    const head = (schedule.props.children as Array<{ props: Record<string, any> }>)[0]!;
    const clear = (head.props.children as Array<{ props: Record<string, any> }>)[1]!;
    expect(clear.props.children).toBe("Clear");
    clear.props.onClick();
    expect(onDueDate).toHaveBeenCalledWith("");
  });

  it("hides the due date from an actor who may not edit", () => {
    const markup = renderToStaticMarkup(createElement(TaskEditModal, {
      kind: "task", title: "Ship the drawer", description: "Detail copy", busy: false,
      onTitle: noop, onDescription: noop, onClose: noop, onSubmit: noop,
    }));
    expect(markup).not.toContain("task-edit-date-trigger");
    expect(markup).not.toContain("due-leaf");
  });
});
