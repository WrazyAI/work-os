# Admin Otto tools and decisions

**Use when:** Changing admin chat reads, proposals, receipts, batches, or New chat.

**Owns:** Thread-native admin tool cards and explicit decision boundaries.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing task-completion previews: [Parent and subtask completion](../patterns/task-rows.md#parent-and-subtask-completion).
- Changing shared chat frames: [In-app chat and shared tool cards](../areas/chat.md).
- Changing the view switch: [Floating companion, Otto, and assets](../areas/floating-companion.md).
- Changing arrival prompts or workspace attention: [Workspace-scoped attention](../areas/floating-companion.md#workspace-scoped-attention).
- Changing recap follows: [Administration settings and recap follows](settings.md).

**Implementation starting points:** [AdminOttoChat.tsx](../../../desktop/work-os-companion/src/adminOtto/AdminOttoChat.tsx), [AdminToolCards.tsx](../../../desktop/work-os-companion/src/adminOtto/AdminToolCards.tsx).

## Admin Otto tools

**Admin Otto tools.** The administration chat uses one thread-native card family
for reads, proposals, and receipts: a paper frame, a clear header and lifecycle
marker, flat rows, and one action region. Its mascot/Admin chip opens the same
Employee / Admin view switch as the floating companion. Tasks, work records/EODs, reviewed
recaps, workdays, person resolution, and every task change each get their own
layout; a proposal never prints raw ids, an unchanged field, or a meaningless
empty value. Independent changes group into one review card with per-item
selection and receipts; a dependent change waits for its prerequisite and is
reviewed again before it can run. An uncertain result is never retried blindly:
the card checks its authoritative status first. `New chat` is explicit in the
sheet header, discards the thread, draft, and unconfirmed previews after the
server fences them, and never reverts recorded work.

**Reviewed-recap recency.** The Recaps tab and Admin Otto recap reads list the
most recent recap window first. Recaps are ordered by the recap's own work
window, not by the order the employee approved them; identical windows break
ties by latest arrival.

**View in App.** Every recap card in the Recaps tab carries one additional
footer action, `View in App`, with an external-link icon, beside `View recap`
and `Listen`. It opens the Tasks & Recaps ledger at that exact recap
(`/work-os/admin/tasks?view=recaps&recap=<id>`), closes the Admin Otto sheet,
focuses the main window, and shows the recap's evidence panel. The floating
companion uses the same validated record-navigation path; it never reopens
Admin Otto's recap reader or a person drawer for this destination.

**Reviewed-recap employee filter.** The Recaps tab places one employee filter
beside Refresh. Inactive, it opens a detached single-choice menu of the
employees represented in the loaded inbox, with each row's recap count; the
menu says when older rows may add more employees. Choosing one filters the
loaded list in place, names the employee in the count line, and turns the
control signal green. Pressing the green control clears the filter in one step.
Arrow keys move between options; Escape and an outside press close the menu.
Tab and Shift+Tab leave the menu and close it, moving to the next control or
back to the trigger, and a refresh that adds employees keeps the focused option.
The choice survives opening a recap and returning to the inbox, and `New chat`
resets it. It is a presentation filter over the loaded rows, never an
authorization boundary.
