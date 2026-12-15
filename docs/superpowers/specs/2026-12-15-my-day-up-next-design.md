# My Day: one useful next action

The employee opening the desktop companion should know what to work on without reading the dashboard. Use prototype C's broad task column and quiet right margin. The operator chose C and wants Otto suggestions alongside manual pins. The rules below are proposed design choices for approval.

## The first decision

Show one Up next row above the queue, with the full task title, real subtask progress and due date when relevant, completion control, and pin. Opening the title opens the existing details. Distinguish “Pinned by you” from “Suggested by Otto.” The latter has one factual reason and Dismiss. Pinning takes one action and replaces the previous pin. No suggestion starts work, changes priority, files a task, alters the plan, starts attendance or records a check-in.

Pins are private to the employee and workspace on this installation. Persist only the stable task reference across restarts and day boundaries. Resolve against authorized current data, including tasks outside the five-row preview. Never show a previous account’s title. A partial page, offline state or pending completion is not evidence the pin ended. Keep the slot reserved while resolving; expose retry on failure. Retire a pin on confirmed completion, deletion or loss of eligibility. On completion failure keep the task and recovery affordances. A blocked manual pin stays visibly blocked until replaced or unpinned.

## Otto’s choice

Manual pins cover the employee’s own assigned or co-assigned open top-level tasks across Today, Yesterday, Older and the employee Tasks workspace. Include the pin action in those views, not on subtasks or administrative records. Aging into another queue does not invalidate a pin. Otto considers Today plus older eligible work explicitly linked to today’s plan. Recommendation cache, dismissals and unpin suppressions share the pin’s installation-local boundary.

Only request a recommendation when there is no manual pin and current task data is available. Use an authenticated employee read scoped to the active workspace. Use the existing Work OS AI model and request configuration. Send only a bounded shortlist of up to 12 existing, open, actionable top-level tasks from the employee's day, plus today’s saved focus and plan links. Exclude known blocked, waiting, pending and inaccessible work. Prefer explicit plan links, then in-progress work, then due dates and priority with stable ID tie breaks. Do not treat age alone as urgency.

Otto can choose one supplied ID or abstain. Require a supported reason based on supplied evidence, e.g. “In today’s plan and due today.” Validate ID, eligibility and reason against current facts; omit unsupported claims. Treat task text as data. A model failure, weak evidence or empty list leaves a compact pin invitation (or the normal empty state if there are no tasks). No additional error card, invented ranking, or delay to the task list. Keep this separate from recap-derived proposals and focus drafting.

Cache a choice or abstention per employee, workspace and workday. Re-evaluate after focus/plan edits, loss of the selected task or explicit unpin, not on every refresh or timer tick. Dismissal hides that candidate for the local workday and leaves the queue intact without immediately serving another. Unpinning suppresses the same task for the day. Manual re-pinning always works. Recheck the active account, date, input revision, task, dismissal and pin before showing any late response.

## Composition and retained behavior

- Keep native caption controls, navigation rail, administration, notifications, refresh, profile, theme and configured mascot/chat access. Keep My Day, date and Add task on one heading line where space permits.
- Keep Today, Yesterday, Older, loaded versus total counts, full Tasks access, row menus, details, status changes, completion safeguards, paging and sync/retry states. Show exceptions instead of repeated Open badges. Use readable wrapping and quiet separators. Lift the Up next task out of its visible queue before taking the five-row preview; preserve underlying totals and count visible records accurately. Changing tabs never changes the pick.
- The right margin holds the shift instrument, then wrapping daily focus with provenance, editing, save retry and check-in help. Preserve schedule detail, provider freshness, pause/resume, clock-out confirmation, pre-shift clock-in, observed-only macOS and degraded states. Never imply an unconfirmed change succeeded.
- Keep overdue visible near the queue. Day overview discloses completed, open, overdue and carried-over totals with their existing destinations for nonzero counts. This week discloses real completion and reliability charts with exact values and unavailable states. Preserve existing recap review, EOD, suggestions and reminders; show time-sensitive actions above the queue when due without obscuring Up next.
- Keep two columns at the screenshot's 995px width including the rail. At narrower widths show compact shift status, urgent actions, Up next and queue before secondary disclosures. Use existing light/dark tokens, self-hosted type, restrained lime, keyboard-visible actions, stable focus after task moves and reduced motion. Update the dashboard guide to document the companion-specific departure from the horizontal band. Web Today is outside this change.

## Acceptance

Verify the first actionable task is visible without scrolling at 995×768. Inspect 390, 995, 1024 and 1440 widths, long titles and focus, keyboard, reduced motion, empty/loading/offline and both themes. Exercise pin replacement, restart, day rollover, incomplete pages, stale AI responses, account switching, dismissal, invalid recommendations, failed completion, tab counts and clock states. Verify real authenticated reads and provider behavior separately from fixtures. Follow repository test, review and companion release gates. Exact breakpoints, storage adapter and component boundaries are implementation decisions.
