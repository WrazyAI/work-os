# Developer diagnostics

**Use when:** Changing debugger categories, scenario controls, Live trace, Export, or window lifetime.

**Owns:** The opt-in debugger category workspace, platform header, and bounded diagnostics history.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing subscriptions, delivery, or performance limits: [Shared seams and performance budgets](../implementation.md).
- Changing trace pagination: [Data truth, async states, and pagination](../patterns/data-and-state.md).
- Changing category navigation or keyboard behavior: [Actions, forms, menus, and keyboard behavior](../patterns/controls.md).
- Changing the rail or caption controls: [Desktop shell](desktop-shell.md).
- Changing a sign-in, setup, or welcome scenario: the rehearsal rules [below](#rehearsed-sign-in-setup-and-welcomes).

**Implementation starting points:** [DebugWindow.tsx](../../../desktop/work-os-companion/src/DebugWindow.tsx), [DebugSidebar.tsx](../../../desktop/work-os-companion/src/DebugSidebar.tsx), [debugSections.ts](../../../desktop/work-os-companion/src/debugSections.ts), [debugParts.tsx](../../../desktop/work-os-companion/src/debugParts.tsx), [useRehearsal.ts](../../../desktop/work-os-companion/src/welcome/useRehearsal.ts).

The companion debugger is an opt-in developer window and a category workspace,
not one scrolling page of controls. Settings lists it only for administrators and
Nightly builds ([Settings](settings.md#settings-as-a-category-workspace)). Its rail groups nine destinations —
Overview, Presets, Sign-in & setup, Welcomes & guides, Workday, and Companion
under Scenario; Backend & writes under Safety; Live trace and Export under
Diagnostics — and one category owns the content stage at a time. Overview states
the master switch and a six-row summary (Preset, Sign-in & setup, Welcome,
Workday, Companion, Reach) that opens the category owning each value. Presets are
one searchable list grouped by what they show, not a grid of cards.

It shares the redesigned app's material and none of its art: the same typeface,
paper canvas, one lime current item, and ink for the chosen option. There are no
scenes, illustrations, tilts, or entrances here. Each page is one sheet split by
hairlines into groups, and a group is rows with the name on the left and its
control on the right. Two or three short options are a segmented choice, more are
a select, and on or off is the shared switch. Text is at least 11px and sentence
case. The window owns its tokens (`--d-*` in `debug.css`); every colour token has
a dark value.

The window opens at about 1000×800 with a 620×520 minimum so the rail and the
content keep their own columns; below 760px the rail becomes one section picker
instead of a second column. The rail follows [desktop navigation](desktop-shell.md#navigation-states): one roving tab stop, one
active destination, and ↑/↓ with Home/End. The 40px caption matches the main
window's: paper, following the material, with the window identity, the status
chips, and the window controls. On Windows it is the caption bar: the native
frame is removed, the header is the drag region, and minimize, maximize/restore,
and close sit at its trailing edge. macOS keeps its native traffic lights, centred
in the 40px bar, and reserves their track. Every field, panel, status, and button
follows the selected material — a hard-coded white field is never allowed in the
dark variant. A persistent action bar keeps Copy scenario JSON and Reset all
overrides reachable from every category, names the preset or custom overrides in
force, and says so when choices are kept but the scenario is off.

A control that cannot act in the current scenario is disabled with the choice
that would enable it named beside it. It is never hidden.

## Rehearsed sign-in, setup, and welcomes

A scenario plays signing in, setting up, and the redesign welcomes through the
app's real screens, with `useRehearsal` standing in for every action behind them.

- Nothing in a rehearsal opens a browser, sends a sign-in, profile, or setup
  request, ends a session, stores an answer, or records a welcome as seen. Live
  writes does not change that: it only lets approvals be filed.
- Progress lives in the rehearsal, not in the scenario, so the preset stays
  Current all the way through. Choosing it again, or Start again, plays it from
  the beginning.
- A failure happens once so that trying again shows the way out. Two last until
  something is done: being offline, and a browser that never answers.
- Changing what goes wrong does not restart the scene; changing where it starts
  does.
- Suggested roles and work are fixed samples. The AI is not asked.
- The administrator welcome needs an account that can open Administration, and is
  disabled with that reason for anyone else.
- New first-run or welcome behaviour adds a preset here in the same change.

## The mascot matrix, window lifetime, and Live trace

The Companion category's 35-state mascot matrix is a glanceable grid, not one
full-width figure per row: auto-fill keeps three or four compact tiles at normal
widths and the grid caps at six columns once the content column is wide. Each
tile holds the 88×99 mascot and its workday/activity label; the tile surface and
label follow the selected material.

It is destroyed when closed and recreated on demand, so it holds no history and
no subscriptions while closed. Selecting another category releases the Live
trace rows and its listener. The tab strip's peer-view contract does not apply;
the rail is a navigation list ([keyboard and focus](../patterns/controls.md#keyboard-and-focus)).

Rows are intentionally dense at 34px. This desktop-only developer surface is an
exception to touch-sized controls; every action remains keyboard accessible and
has a visible focus state.

The live trace reads the host's diagnostics history: 1,000 events in memory,
newest first, read in pages of 50 with at most 100 rows loaded at once ([paged and streaming lists](../patterns/data-and-state.md#paged-and-streaming-lists)).
Method and path appear inline on request spans, and duration appears inline on
completed and failed spans. The category is the row's title, and the message
appears only when it adds something the category does not. The source value and
full JSON appear only in the expanded row. Spans at or above one second are
marked slow. Search, level, and source filters apply to the whole history, not
just the loaded rows. Pause freezes the view and resumes with a refresh. Clear
view sets a sequence floor for the lifetime of that debugger window: later events
remain visible, earlier events do not reappear, and disk logs remain untouched
and available to Export.

This is the one place where a dense diagnostic list is intended. The [rejected treatments](../foundations.md#explicitly-rejected-treatments) rule
against a permanently visible diagnostic wall applies to product surfaces, not to
this opt-in developer window.
