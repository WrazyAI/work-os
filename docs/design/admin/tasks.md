# Administration tasks and recaps

**Use when:** Changing the organization task list, actions, dates, sort, counts,
the activity-recap ledger, or its evidence detail panel.

**Owns:** Admin task layout, the explicit admin-only effective-due-date rules,
the Tasks & Recaps view switch, and the read-only recap ledger with deep links.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing shared row/menu/status behavior: [Task rows, status, and selection](../patterns/task-rows.md).
- Changing drawer evidence: [Task drawers and completion evidence](../patterns/task-details.md).
- Changing filters or menus: [Actions, forms, menus, and keyboard behavior](../patterns/controls.md).

**Implementation starting points:** [TasksPage.tsx](../../../desktop/work-os-companion/src/admin/TasksPage.tsx), [RecapLedger.tsx](../../../desktop/work-os-companion/src/admin/RecapLedger.tsx), [TaskAttachmentIndicator.tsx](../../../desktop/work-os-companion/src/admin/TaskAttachmentIndicator.tsx), and the web peer [AdminRecaps.tsx](../../../src/modules/work-os/admin/AdminRecaps.tsx).

## Tasks & Recaps views

The administration destination is **Tasks & Recaps**. A two-tab switch opens
either the organization task record or the activity-recap ledger. The switch
writes `?view=recaps` (plus `?recap=<id>` while a recap is open) to the
URL. Tasks stays the default when no recap query is present.

The companion page is the **Docket**. One control row under the masthead holds
all three controls: **Tasks | Recaps** first, then the **List | Calendar** switch
and Add task at the far end. They share that row at every width. Under 460px
List, Calendar, and Add task show only their icons and keep their names for
assistive technology; Tasks and Recaps keep their words. The two layouts show
the same records and never stack:

- **List** (default) opens with a lime summary: the open count for the whole
  record in the current scope, and one button that opens the overdue tasks it
  counts. Recaps use the same summary for the period's total and the recaps
  awaiting review.
- **Calendar** replaces that summary with a cobalt week, Monday to Sunday. Each
  day states its exact count in words, with dots for its load and orange for
  overdue. Choosing a day narrows the list below; choosing it again returns the
  whole week. Tasks sit on their effective due date, recaps on their recorded
  local date.

Below 900px the views and search stay on the page and person, project and order (or a
recap's person, status and dates) open from one
[Filters button](../patterns/controls.md#narrow-filters). When that window is also 700px
tall or less, the lime summary becomes one line without its drawing, so tasks start in
the upper half of the window.

Search, person, project, status, and sort belong to the page and survive a
layout change. A day filter does not: it is cleared on leaving the calendar.
Leaving the section keeps all of it; see [Returning to a section](shell.md#returning-to-a-section).

**Meaning of color.** Lime is the summary and finished work, cobalt is the
calendar and work in progress, orange is only ever overdue. Faces are the shared
`PersonPrint`; this page never chooses, stores, or guesses an appearance.
Styles live in [docket.css](../../../desktop/work-os-companion/src/admin/docket.css),
scoped to the page and the layers it opens.

**Counts.** Every total comes from the server: `summary` on the list endpoint
and `GET /api/work-os/admin/tasks/calendar` for the week. The client never
presents loaded rows as a total. When a figure is missing, from an older server
or a failed read, it is left out, and the ledger still says how many rows it
shows.

## Recap ledger

**Recaps** reads the bounded admin activity-interval record for the selected
range (last 30 days by default, with last 7 days and today available), person,
status, and search. It accumulates the 200-row pages so matching recaps in the
selected range stay reachable. It shows ready recaps of every review state,
grouped by the
employee's local report day, newest day and newest work window first. Each row
names the person, short state, window, headline, one line of detail, and its
screenshot / GitHub / GoHighLevel counts; raw report ids and model scratch
fields never appear. Status words stay short in the ledger — Confirmed,
Corrected, Auto-approved, Approved by admin, Corrected by admin, Awaiting review
— and the full provenance remains in the detail panel.

Selecting a row opens a read-only detail panel beside the ledger on wide
screens and as a slide-over on narrower layouts. It leads with the person,
state, window, headline, detail, observed activity, flow, employee correction,
and noted gaps, then keeps evidence behind plain disclosures: Screenshots,
GitHub, GoHighLevel, and How this recap was made. On the reader's own recap, Screenshots is
the shared [sideways strip and preview](../areas/recaps.md#screenshot-strip-and-preview).
A teammate's picture opens only in [Evidence](evidence.md#screenshots), for a
disputed or flagged record and with a reason, so a teammate's recap here lists
each shot's description, says where such a picture opens, and requests none. Screenshot retention and usage are called
out only when exceptional (`Not used in recap`, `Image expired`), coverage is
one quiet line, provider activity keeps its Performed / Triggered relation and
safe external link, and How this recap was made carries reviewed/generated times, coverage,
payroll auto-approval, retention, and the context-not-completion note.
Unnecessary section chrome is omitted. Previous/next and close controls are
icon-only with accessible names and follow the ledger's order; the panel closes
on Escape and returns focus to its ledger row. At 1180px and below it opens over
the ledger as a focus-trapped layer.

Recap details are read-only and never add employee review or admin decision
controls. An administrator reviews their own recaps on the employee
[Recaps page](../areas/recaps.md#recaps-page), which is where the floating
companion's `View in app` goes. `Open record` on a
recap in Otto, floating or in the app, closes the in-app Otto and opens that
recap's detail here; it never reopens the recap inside Otto. A direct link
resolves its one recap even when it sits outside the visible ledger range, so
links from Otto always land on the named recap. The shared pure model in
`packages/work-os-shared/src/admin-recap-ledger.ts` owns status words,
filtering, evidence tallies, grouping, and day labels for both surfaces.

## Task record

**Tasks** is one flat table, never grouped by project, which stays a small
per-task detail beside priority and labels. Four views cover the record: Open,
Overdue, Completed, and All, each with its exact size in the current scope. One
toolbar holds the views, search, the person and project pickers, and the sort.

Each row reads: completion mark and title, assignees, due date, status, and the
trailing ellipsis menu. The mark completes or reopens the task under the same
capability as the menu. Titles stay on one line and reveal the rest on hover or
focus; below 700px each task becomes a stacked entry whose title takes a second
line, because touch has no hover. The description, labels, priority, creation
date, assigner, subtasks, and evidence are in the task drawer. Assignee ids
resolve through the roster, so a task with a real assignee never reads as
Unassigned. Employee-attached evidence shows the small stack of file and image
cards beside the row's details; a task without evidence shows no indicator.

The row menu is the companion's shared one
([task rows and readable overflow](../patterns/task-rows.md)): status, completion,
Edit task, Assign, Archive (reversible), and Delete permanently, each present
only when the capability payload allows it.

The **task drawer** has Details, Subtasks, and Evidence tabs. It carries the
status control, the assignee set, and the lifecycle actions under the same gate.
Archiving or deleting waits for confirmation. A subtask opens in the same drawer
with a way back to its parent. A task that records an expected outcome says it
needs evidence before completion, and the server's refusal is shown in place.

**Forms.** Add and Edit share one drawer. An unfinished new task is kept when the
form closes and offered again; closing a changed edit asks first. A failed save
keeps every field and states the server's reason. No action reports success
before the server has answered, and an offline change fails at once instead of
queueing.

**Desktop paging.** The companion requests 100 rows at a time and appends each
page with **Show more**, without replacing rows already loaded. Search runs
against the whole record on the server; loaded rows answer the keystroke first.
Column sorting applies to the loaded rows and the page says so while more
remain. A failed continuation keeps those rows and offers a retry.

**Remaining web paging gap.** [AdminTasks](../../../src/modules/work-os/admin/AdminTasks.tsx)
increases the requested limit with Load more, but does not advance an offset;
the [list endpoint](../../../src/app/api/work-os/tasks/route.ts) caps that limit
at 200.

## Task dates and overdue counts

**Task dates.** The Due column states the near days by name (Yesterday, Today,
Tomorrow) and the rest as a letter-month date, with the year only when it is not
the current one. A task with no recorded due date reads against the default it
implies, one day after it was created, and carries a small **Default** tag so
the date never passes for one someone chose. The derived value is the effective
due date everywhere: the status pill, the Due sort, the calendar, and the status
lock. The creation date is on the due date's title, in the drawer, and in the
sort menu. A task whose created date is also missing reads **No date** and
claims no overdue state.

The effective due date drives both the Overdue pill and the status lock in this
record: an open task past its effective date cannot change workflow status
until the date is today or later, even when no due date was ever recorded. The
workday that rule compares against is the acting administrator's shift-local
date; only an administrator with no person mapping falls back to UTC. The
edit form still seeds and writes the recorded date, so saving it never turns
the derived default into a recorded one; a task with no recorded date opens
the editor empty, and the date the operator types becomes the real due date.

**Existing comparison-day gap.** The companion's
[TasksPage](../../../desktop/work-os-companion/src/admin/TasksPage.tsx) uses the
device-local `todayIso()` from [data.ts](../../../desktop/work-os-companion/src/admin/data.ts)
for every administrator and sends that day to the list endpoint. It does not
yet resolve the administrator's shift-local day or the unmapped administrator's
UTC fallback. Around calendar boundaries, row warnings, status locks, and list
counts can disagree with the required rule above. Device-local time does not
replace that approved rule.

**Recorded versus default overdue.** The summary button leads with every overdue
task, because that is the list it opens, and its second line splits the figure:
how many are past a recorded date and how many are past the default. Both read
Overdue on the row. The shared `countAdminTaskRecord` returns `overdue`,
`overdueRecorded`, `open`, `completed`, and `completedWeek`.

## Sortable tables

**Sortable tables.** The administration task record opens newest-created first
— the created date the row shows, the provider's stamp before the local record
— with the most recently updated row as the tiebreak, then the effective due
date; a row missing a value in any step stays after the rows that record one.
The sort menu offers every order, Created included; the table head offers the
same ones for its four labeled columns. Every labeled column header is a button: the first activation applies
that column's natural order — A→Z for Task and Assignees, newest first for
Created, earliest first for Due (which orders by the row's effective due date,
the derived default included), attention order (Overdue → Pending/In progress →
Done) for Status — a second activation reverses it, and another column switches
to its own natural order. Rows missing the sorted value stay last in both
directions, and ties break by title then id so the list never jitters. The
sorted column's `th` carries `aria-sort` with an always-visible direction
indicator, inactive columns reveal a quiet affordance on hover or keyboard
focus, and the empty actions column is never sortable.
