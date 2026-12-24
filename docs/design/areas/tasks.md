# Employee task workspace and finder

**Use when:** Changing employee Tasks page layout, views, sorting, pagination, or the task finder.

**Owns:** Employee task navigation and list-level behavior; the shared row and drawer have separate owners.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing finder transition timing: [Focus, finder, and workflow transitions](../patterns/workflow-dialogs.md#focus-finder-and-workflow-transitions).
- Changing row layout, selection, status, or completion: [Task rows, status, and selection](../patterns/task-rows.md).
- Changing the task drawer or attachments: [Task drawers and completion evidence](../patterns/task-details.md).
- Changing the focus strip or plan disclosure: [Planning, focus, and suggested goals](planning-and-focus.md).
- Changing finder focus, menus, or keyboard interactions: [Actions, forms, menus, and keyboard behavior](../patterns/controls.md).

**Implementation starting points:** [TaskFinder.tsx](../../../desktop/work-os-companion/src/TaskFinder.tsx), [taskWorkspace.ts](../../../desktop/work-os-companion/src/taskWorkspace.ts), [EmployeeTasks.tsx](../../../src/modules/work-os/employee/EmployeeTasks.tsx).

Tasks is the operational work surface. It must look more like a precise
workspace than a list of cards.

## Page order

1. Masthead title and date navigator. The navigator states the date, so the
   title does not repeat it.
2. One compact agenda strip on the page surface, with no box, gradient, or
   meter: a sentence-case label, the focus statement, a truthful plan read in
   words (`N of M planned tasks done`), one open-focus control, and the
   unfinished-work action only when there is some. A saved focus says nothing;
   the strip mentions saving only while it runs or when it needs a retry.
3. One flat task-list panel whose header borrows the dashboard queue's outline:
   the four views (My day, Unfinished, Completed, All tasks) are the panel title,
   and two icon-only controls — Search and Add task — ride the trailing
   edge. Search holds the date filters, so there is no second button for them.
   They wrap below the views only when the header runs out of width.
4. The list's own header row — the quiet sortable column row for Name, Date
   Due, and Status — carries labels only; Add task belongs beside the finder
   controls above it. The date and status tracks keep the width the rows use.
   The column labels are written as words, not
   shouted labels, so the row reads as a quiet table header.
5. Shared anchored composer with reserved bottom clearance.

Do not put a permanent focus editor or oversized hero above the table. Focus
editing belongs to the shared composer/editor.

## Toolbar and task finder

The Tasks page has one date navigator in the masthead, one task-list panel, and
one task list. The panel header carries the views and compact icon-only Search
and Add task controls on one row while width permits; controls ride the
right edge and wrap beneath the views rather than compressing them. Do not repeat a Task queue heading or
status section headers. The list begins with one quiet sortable column row for
Name, Date Due, and Status; the row aligns to the task, due, and status tracks
and carries no action. Keep the canonical default order visible through the row
sequence: due date latest-first, open work above completed work, and undated
items last.

In the employee companion, Search opens one unified task finder, independent of
the page view and selected day. It focuses the text field and carries the date
controls inline. Status pills (All, Pending, In progress, Overdue,
Completed) intersect with text and an inclusive task-attributed date range
before server pagination. All is default; dates use the existing workday
attribution, not a new due-date-only interpretation. Presets are Today,
Monday-based This week, Last week and Custom range, with a removable range chip.
The finder is a crisp paper surface with a feathered outer edge over the plain
[scrim](../patterns/paper-sheets.md#scrims); no text or control is blurred. Results page in 50s and open the
existing task drawer after closing the finder. Escape or dismissal restores its
originating toolbar control; closing never filters or navigates the page behind
it. The native modal owns inert background and focus, the result area scrolls,
and narrow/short windows retain every control with no horizontal overflow.

### Paper Trail treatment

In the desktop companion the employee Tasks page carries its own printed
"execution ledger" treatment, separate from My Day's daily briefing. It is
presentation plus the Up next integration only: every view, count, filter,
sort, page, permission, history rule, and action below keeps its contract.
Everything is scoped by `body.paper-tasks-open`, set while the employee My Day,
Tasks, or Evidence view is mounted and, on any other employee page, only while a
task is open, being created, or being edited. Portalled task dialogs, menus and calendars then inherit the
material without changing Settings, Insights, or Administration.

- **Composition.** A clean masthead with the date navigator; the task ledger on
  the left and, at stage widths of 810px and above, a right-hand rail with the
  Up next ticket above today's focus card. Below 810px the focus card, then the
  ticket, then the task list stack in that order so the work stays reachable.
  Historical days have no Up next ticket; their focus record runs full width
  above the read-only list.
- **Up next ticket.** Reads the real `useUpNext` controller shared with My Day:
  pin/unpin, Otto's suggestion, its grounded reason and dismissal, loading,
  error and retry states all come from that one source so the two pages cannot
  drift. The queue is the live open work: a pinned or suggested task leads,
  then today's focus plan in rank order, then the rest of the open day in its
  urgency order. Picking another ticket in the queue is view-only. Completing
  the displayed task advances to the next useful one, and tasks that vanish,
  complete, or change elsewhere leave the queue truthfully.
- **Focus card.** Cobalt stationery with the rosette, full-wrapping focus
  statement, provenance/save state, a restrained planned-task tick meter, the
  unfinished-work action (short count on the card, full wording for assistive
  technology), and the focus details trigger. It remains a press target for
  the shared focus details dialog; the dialog, plan disclosures, and goal
  editor keep their contracts.
- **Ledger rows.** Checkbox, typeset task body, subtask tally (up to eight
  printed ticks, or a proportion bar for larger lists, with the tabular
  fraction), due date, status and menu columns; long titles wrap and the
  description is limited to a readable measure. The tally replaces the shared
  progress ring inside Tasks only. Below 720px of list width the due and status
  columns fold under the title; below 440px the tally drops and descriptions
  are hidden so the title, completion control and menu keep their width.
- **New task.** A draft of the card the task becomes. The title and notes are
  typed straight onto the lime ticket, in the type and order the task panel uses,
  with no field boxes or labels above them; both keep accessible names. A long
  title wraps and the card grows. The due date
  sits under the card, starts at **No due date**, and is saved exactly as shown.
  People read as name chips with their own remove
  button, starting with the author. **Add people** unfolds one searchable list
  below (search appears past five people); an email shows beside a name only when
  it adds something. The dialog is pinned near the top, below the title bar, so
  unfolding grows it downward and never moves the text being typed. On narrow
  windows it is a detached bottom sheet. Enter in the title creates the task;
  notes keep Enter for new lines and submit with Ctrl or Cmd + Enter. Escape
  steps back one layer at a time: the discard question, the people list, then
  the draft.
- **Task docket and evidence dialogs.** Edit task and Complete task / Attach
  evidence use the printed docket: a lime stamp beside the title, a barcode and
  close action. Edit task keeps the editorial outcome field and the tear-off
  due-date leaf as its side column. New task and these dialogs still own the same
  fields, validation, capability gating, dirty-draft discard guard, Enter
  submission where supported, file validation, persisted completion phases, and
  error recovery. Completed evidence is a printed slip, not a native file input.
- **Date picking.** The date navigator, finder From/To range and task due date
  use one accessible calendar popover: Monday-first month grid, month and year
  selectors, bounded previous/next month, selected and current-day treatments,
  disabled out-of-range dates with an accessible reason, arrow/Home/End/
  PageUp/PageDown keyboard navigation, Escape dismissal and focus return, and a
  bottom-sheet presentation on narrow viewports. The finder keeps its native
  modal top-layer ownership by mounting the calendar inside that dialog.
- **Finder.** The search surface keeps its unified all-tasks scope, status
  pills, attributed-workday date range, presets, result paging and keyboard
  navigation. Its date panel is a flat editorial section (presets as
  typographic toggles and two range plates with an arrow axis) instead of a
  nested filter card; the finder heading states the page purpose without a
  subtitle.
- **Task sheet.** The detail drawer opens with a slim printed folio rail
  (barcode, project/milestone or `Task` fallback, hairline underside) and its
  more/close actions as an inline row of quiet 40px buttons that never wrap.
  The sheet itself receives initial focus so the header does not open with a
  focus ring, while Tab and Shift+Tab stay inside the panel; the task finder
  and the docket/evidence modals open from the same sheet language. On narrow
  viewports the drawer is a bottom sheet with the same rail.
- **Material and type.** Warm stationery (`#f3f1e9`, Soft ash `#232422` in
  dark), near-black ink, lime task identity (`#d2fc64` / `#c3ef58`), cobalt
  focus (`#344fe4` / `#344fd4`) and restrained orange for the avatar; the
  bundled TrailInter face supplies all type. Fluid type multiplies the complete
  fluid expression by `var(--text-scale, 1)` so appearance text scaling remains
  exact; dark mode keeps the lime ticket with its own ink.
- **Motion.** Short, interruptible opacity/transform transitions only: ticket
  swap on selection, checkbox/tally/progress interpolation, docket and drawer
  entrances, menu and calendar reveals, and the existing row leave cascade.
  Routine data refreshes do not replay entrances; `prefers-reduced-motion`
  removes transforms and animation while keeping state.

The prototype layout selector exists only in the development `TasksPreview`
study and never renders in the production workspace.

## Views and ordering

My day is strictly day-scoped and leads with its work split into urgency
groups: Overdue, Due today, Later, then No date last. The group order never
changes with sorting so urgency can never be buried, and the active column sort
orders rows inside each group. The groups do not print a header row each: [task rows and readable overflow](../patterns/task-rows.md)
keeps status section headers out of the list, and a group header stacked
directly under the column row reads as a second header while only restating the
status pill every row already carries. The row sequence carries the grouping and
the view tabs carry the counts. Unfinished is
open backlog, with overdue work first; the default order applies within each
group. Overdue is the complete current-workday overdue set: open work with a
real due date before the workday, including work also scheduled for My day. It
always uses the current workday, clears a pinned history date when selected,
and hides the masthead date navigator while active; it loads through the
finder history route with `status=overdue&completed=false`, so the predicate and
counts apply before pagination. Completed is historical record. All tasks is the
complete inspectable set. Every view loads 50 parent
tasks at a time from the authorized server-side result set. `Load more` appends
the next cursor page and keeps prior rows in place; it is explicit rather than
automatic. Search, date filters, and sort apply before pagination and reset the
cursor to the first page. Counts describe the complete filtered result set, or
state `Showing N of M` while pages remain. This is a deliberate exception to the
streaming-list contract ([paged and streaming lists](../patterns/data-and-state.md#paged-and-streaming-lists)): the Tasks list loads only on the explicit
control, keeps every appended page mounted so the employee's full working
context stays in place, and states the complete filtered total in each view
chip while `Showing N of M` reports the loaded window. The streaming contract's
sentinel loading and mounted-row window belong to live, unbounded feeds such as
the debugger trace.

The default order is due date latest-first, with open work above completed and
undated items last. Within a My day group, tasks with the same due date (or no
due date) appear newest-created first; later updates do not move older tasks
ahead. Explicit column sorts continue to order by their selected field. My day is assembled on the client, so its list, its view
chip, and the agenda-strip counts all derive from the same day list (the
canonical default order only applies where the server pages a view; a client
view whose rows skip the active sort would make the column header lie). The
strip counts name exactly what they measure — overdue, due today, done today —
and never repeat a view chip under a different definition. The Tasks column row exposes Name, Date Due, and Status
sorting. Activating a column starts in its natural direction, toggles on the
second activation, and restores the default on the third. While My day keeps
its own default order, no column reads as sorted: the urgency groups lead, so an
arrow on Date Due would contradict the rows beneath it. The choice persists
for the Tasks workspace, and paginated results must be sorted before pagination
so the visible order represents the complete filtered result set rather than
only the loaded page. The active-day dashboard keeps its own sort preference.

Overdue means an open task with a valid due date before the current workday.
Undated old work is carryover, not overdue. This is the employee and companion
Tasks predicate. The administration record is the one documented exception:
its overdue predicate includes the default due date it derives (creation plus
one day), and [Administration task dates](../admin/tasks.md#task-dates-and-overdue-counts) states that rule and its headline split.
