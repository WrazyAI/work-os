# Notifications and review reminders

**Use when:** Changing the bell, notification panel, pop-up cards, the update strip, persistent warnings, or suggestion-review entry.

**Owns:** Audience separation, destinations, receipts, reminders, and administration notification placement.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing memory review: [Work Memory](memory.md).
- Changing recap next-step decisions: [Next-step suggestions after recap approval](next-steps.md).
- Changing bubble dismissal: [Floating companion, Otto, and assets](floating-companion.md).
- Changing workspace arrival behavior: [Workspace-scoped attention](floating-companion.md#workspace-scoped-attention).
- Changing administration navigation: [Administration shell and shared contracts](../admin/shell.md).

**Implementation starting points:** [NotificationsBell.tsx](../../../desktop/work-os-companion/src/NotificationsBell.tsx), [NotificationFlyouts.tsx](../../../desktop/work-os-companion/src/NotificationFlyouts.tsx), [UpdateStrip.tsx](../../../desktop/work-os-companion/src/UpdateStrip.tsx), [updateNotice.ts](../../../desktop/work-os-companion/src/updateNotice.ts), [notifications.css](../../../desktop/work-os-companion/src/styles/notifications.css), [SuggestionReview.tsx](../../../desktop/work-os-companion/src/SuggestionReview.tsx).

The notification center is one paper sheet that opens beside the rail. Its one
entry is the rail's `Notifications` row (`Inbox` in the bottom bar); while
Settings replaces the rail with its own navigation, the same entry moves to the
masthead, so there is never a second bell or a second count. The EOD attention
pill and the dock open the same sheet. A scrim covers the page but not the rail,
which stays lit and usable. At the 560px small class the sheet rises from the
bottom edge. It lists what needs the employee right now. The employee badge counts the unread
items among memories awaiting review, one recap slot, overdue tasks, and
outstanding EOD days; read-but-pending rows stay in the list. The Admin tab
keeps the live workspace decision count.

- **Audiences** — the header names the sheet and holds the close control. An
  administrator's sheet carries two tabs under it: Employee (the signed-in
  account's own reminders) and Admin (the live workspace record). The tab that belongs to the current workspace is selected whenever the
  panel opens, so opening the bell in Administration never lands on a personal
  reminder first; closing and reopening resets the tab to the workspace even
  if the last visit ended on the other audience. Each tab names its own count,
  and the closed bell's badge names the audience its next open will show. The
  tablist is reachable through its selected tab; ←/→ move and activate,
  Home/End jump to the ends. A non-administrator sees the single Employee list
  and no tablist.
- **Summary** — one card above the rows states the total they add up to, and
  never restates a row: lime with `N unread` for the person, blue with `N need
  attention` and today's pulse (on shift, paused, recaps, tasks completed, evidence) for
  the workspace. A read list says `All read` with the number still open; only an
  empty list says the employee is caught up.
- **Read state** — the employee badge is unread, not total workload. A row is
  seen when it is actually visible in the open panel (half the row for about a
  second) or when the employee opens it; aggregate memory and overdue rows mark
  every current underlying key, and the overdue row also marks its daily row
  key, so a later fact or task arrives unread. Read state is held per person on
  the server, so opening the panel on one device clears the badge on another.
  Read-but-pending rows stay visible. A row seen during a visit is recorded at
  once but keeps its unread mark until the sheet closes, so opening the sheet
  never erases what was new. `All` / `Unread` filter the list, and `Mark all
  read` writes the same per-item record for every current key. Reading never
  confirms, submits, or completes the work. There is no `Mark unread`, because
  the read record has no way to express it. The Admin tab stays a live decision count
  rather than an inbox.
- **Rail counts** — the employee rail's Tasks, EOD Review, and Settings count
  pills state pending work, not unread notifications ([desktop shell](desktop-shell.md#navigation-states)).
  They clear when a task is completed, an EOD is submitted, or a proposed
  memory is reviewed — not when the destination is opened. They cap at `99+`
  and disappear at zero; the bell remains the one unread inbox. The
  administration rail's Tasks pill counts overdue tasks across the workspace and
  its EOD Review pill counts submitted reports awaiting review, both from the
  same overview the Admin bell reads ([administration shell](../admin/shell.md#shell-and-navigation)).
- **Admin rows** — the Admin tab reads the same live overview as the Overview
  page. `Needs your decision` carries every attention record the record
  reports — EOD reports awaiting review, teammates with unsubmitted EOD days,
  overdue tasks, disputed evidence, and configuration blockers — with its real
  count, severity tile, and the action that resolves it. Each row opens the
  exact surface: Review, the filtered Tasks record, Evidence, or Settings. A
  clear queue states that no decisions are waiting instead of hiding the
  section. `Recent team
  activity` is the overview's own newest-first timeline of updates, recaps,
  completed tasks, evidence, and EOD submissions; a completion opens that
  person's Completed tasks, a report opens their EOD review, evidence opens
  their evidence, and an update or recap opens their People record. `Open
  overview` closes the list with the page that owns the full record. The Admin
  tab offers no read filter: the workspace has no per-item read state.
- **Employee concerns** — one aggregate row above the decision queue, never a
  row per concern. It reads `N unresolved employee concerns` with the teammate
  count and a short type breakdown, or the specific sentence when only one
  concern is pending. `View concerns` acknowledges the batch and opens People on its
  Pending ledger; `Dismiss` acknowledges only. Acknowledgement is per
  administrator and server-held, so it follows the account across devices.
  The concerns remain pending in People until an administrator resolves them.
  Acknowledgement advances only through the latest concern instant the panel
  displayed, so a concern that arrives during the click stays unread. While an
  immediate `eod_missing` concern is pending, the bell suppresses the broader
  `eod_outstanding` backlog row so one report is not counted twice; the
  Overview keeps the backlog. The row is never marked read by visibility
  alone, because its actions are explicit.
- **Rows** — each row is an icon tile, a title, one line of meta, and a
  one-word tag naming the state (`Review`, `Overdue`, `Needs draft`, `Draft`,
  `Returned`); overdue and returned work take the warm alert tone. The mascot
  mark belongs to arrivals (flyouts), not to rows. The memory
  row reads `This is what Otto remembers about you so far` with its proposed
  fact count and opens the memory modal ([Work Memory](memory.md)) on its review tab; the recap row
  reads `Your recap is ready` with the interval label and opens the floating
  companion on its [unapproved recaps](recaps.md#recent-activity-stream). An
  outstanding EOD row names what the day needs, then its date, observed time,
  and completed tasks, and opens that exact day. An overdue
  row under `Needs attention` reads `N tasks are overdue` (`1 task is overdue`
  in the singular) with a danger-tinted alert tile, one line of unfinished-work
  meta, and an `Overdue` tag; it opens the Tasks workspace's Overdue view on
  the current workday. The view is the authoritative overdue set: open tasks
  with a real due date before the workday, including work also scheduled for My
  day. The row count, the Tasks Overdue chip, and the digest title are the same
  server count, so the row never disagrees with its destination, and it
  disappears the moment the work is done.
- **Arrival** — a new memory candidate or a ready undecided recap announces
  itself exactly once per item: an in-app flyout carrying the mascot mark and
  one `Review` action, a standing panel row until it is resolved, and a system
  notification when the window is hidden. The floating companion keeps owning
  recap system delivery so one recap never fires two system toasts. Overdue
  work uses one daily digest instead of a per-task stream: the first positive
  overdue count of the employee's workday shows one persistent card (`N tasks
  are overdue`) with the mascot mark, `Review`, and the existing close control.
  A zero count records nothing, so the first overdue task later that day can
  still produce the day's digest; after it shows, further growth only updates
  the bell. The local digest registry is best-effort per device and never
  suppresses the bell row. When the main window is hidden the same digest goes
  out as a companion toast whose `overdue` target opens the same view.
- **Daily overdue row** — the keys response carries the per-task overdue keys
  and a separate `overdue:digest:<workday>` row key. The row is unread if
  either is unread; the daily key rotates at the workday boundary. The badge's
  overdue category is the larger of the unread per-task count and one for the
  daily row, so three tasks plus the marker contribute three, and a read task
  set plus an unread marker contributes one. The marker never adds an extra
  task item.
- **Freshness** — the keys query polls every 60 seconds, and task writes that
  can change completion, due date, creation, archive, or deletion invalidate
  it. The count and unread keys follow local task writes without waiting for
  the next launch.
- **Announcement memory** — the arrival registries, including the daily overdue
  registry, remain best-effort local memory: losing them may re-announce once,
  never lose a reminder, and the panel always reflects live data. The panel's
  own unread/read state is the server-held record described above, not the
  local announcement registry.
- **States** — loading reserves geometry with skeleton rows; an error keeps the
  last list and offers an inline retry; the empty state says the employee is
  caught up. Escape, outside press, and the close control dismiss the panel
  unless a layer above it took the key. Tab stays inside it, a background
  refresh never moves focus, focus lands on the first row (or the close control) on open and returns to
  the bell, and arrow keys move between rows.
- **Suggestions waiting for review** — a second settings band below What Otto
  remembers, with `Waiting` and `Need attention` counts and one `Review`
  action. It opens the decision modal: `Waiting for your decision` items offer
  `Approve` and `Reject`; `Couldn't be applied` items keep their failure reason
  and offer `Try again` and `Dismiss`; outdated items dismiss only because the
  task moved on. Approving or dismissing refreshes the task surfaces the change
  could touch. Recap-sourced next steps never appear here — they belong to the
  mascot chat moment ([next-step suggestions](next-steps.md)) or its compact bubble — and nothing is written back
  until an approval.

## Update strip

An app update never competes with other messages. It has its own full-width
strip under the title bar, on every page of both workspaces, and never appears
as a pop-up card.

- **Quiet until it can be acted on** — with automatic checks on, a new build
  downloads in the background and the strip appears once it is ready, so the
  only step left is `Restart and update`. With automatic checks off, the strip
  offers `Download update` first. Nothing restarts the app on its own.
- **Later** — folds the strip into a lime `Update ready` button in the title
  bar, which stays until the update installs and reopens the strip. The strip
  returns after 20 hours, so it is back for the next workday. Three days after
  the person first had something to act on, `Later` is withdrawn.
- **Trouble** — two failed background downloads retry silently; the third shows
  the strip in the danger tint with the reason and `Try again`. A failed install
  does the same. A ready update stays on offer while a newer build downloads.
- **Hidden window** — one system notification per version, at most one a day,
  held back while `Later` applies. A notification the system refuses is tried
  again at the next check.
- **Unsaved work** — an install asks about unsaved profile changes when it is
  about to start, and only ever installs the version the person agreed to.
- **Layout** — the strip takes real space: `UpdateStrip.tsx` publishes its
  height as `--update-strip-height`, and anything pinned under the title bar
  uses `--app-frame-top`. Dialogs and the opening screen still cover it.
- **Focus** — `Later` moves focus to the title-bar button; reopening moves it
  into the strip. Arrival is announced politely and never takes focus.

## Pop-up cards

Cards wear one Paper Trail material on every page of every window, in light and
dark, from `styles/notifications.css`. Do not restyle them per page.

- **What clears itself** — confirmations after 6 seconds, information after 7,
  and either after 10 when it carries an action. Hover or keyboard focus pauses
  the timers. Errors, warnings, and persistent notices wait to be closed; the
  one exception is an unexpected runtime error, which nobody can act on.
- **Order** — receipts on top, newest first, then the notices that need the
  person, which hold the corner so their buttons never move under the pointer.
  Cards are always readable in full, never stacked behind each other.
- **How many** — four, or three in windows under 760px high, then `Show N more`.
  All but one of those places are kept for standing notices, so a burst of
  receipts cannot hide them. `Clear all` appears from three closable cards
  and leaves locked cards alone. Keyed notices are never dropped.
- **Place** — bottom right, above Otto's closed launcher; beside the open chat;
  bottom left while a side panel is open; top left when the window is too narrow
  to sit beside the chat; full width under the title bar at 560px and below.
- **Dialogs** — cards wait while a centred dialog is open, with their timers
  stopped, and return when it closes. Only a failure raised while it is open
  shows, at the top centre, so no card covers a dialog's buttons. Side panels
  keep the bottom-left rule above.
- **Setup and welcomes** — every card waits, failures too, until the scene has
  gone. It covers the whole page, so a card under it could be reached but not seen.
- **Settings** — while cards are up, a settings page can scroll its last row
  clear of them.
- **Focus** — closing a card from the keyboard moves to its neighbour.

## Administration notifications

**Notifications.** The rail carries the same notifications entry and sheet as
the employee workspace ([notifications](notifications.md)). Its Employee tab reads the signed-in
administrator's own notifications: the memory row opens the memory modal in
place and the recap row opens the floating companion, while overdue and
outstanding EOD rows switch to the employee view first and then open the exact
surface they name. Its Admin tab reads the live
workspace overview — the decision queue, today's pulse, and recent team
activity — and opens the exact administration section each row names. The bell
defaults to Admin while Administration is the current workspace and to
Employee in the personal workday. While the panel is open it owns the layer
above the receipt stack, whose cards keep their position underneath.
Administration also uses the shared in-app flyouts: every confirmed write
leaves one transient receipt
naming the persisted outcome, failures keep the page's own inline notice and
offer retry there, and the fired-and-forgotten Nifty sync is the one write that
also raises a failure flyout. Nothing fires for a queued or uncertain write.
Two standing conditions hold persistent cards under stable keys: an overview
snapshot older than ten minutes, and a workspace status reporting a missing
migration or an unusable Nifty connection. Every notification — both standing
persistent cards and transient receipts — uses the shared
[pop-up cards](#pop-up-cards) with the same placement as the employee view.
