# Paper Trail Tasks — production implementation verification

Visual comparison gallery: [index.html](index.html)

## What changed

- Approved Paper Trail prototype B is the real employee Tasks experience in the companion: a printed ledger of task rows with tick tallies, a live Up next ticket backed by the shared `useUpNext` controller, a cobalt Today's focus card, and independently scoped materials (`body.paper-tasks-open`) that leave My Day, Settings, Insights and Administration untouched.
- Every Tasks-owned surface carries the same language: task details drawer, the new task / edit task / completion evidence dockets, the task finder and its editorial date controls, the shared accessible calendar picker, focus details, unfinished work, status and assignment menus, attachment previews, confirmations and the task composer dock. The New task docket is a single full-width sheet — the outcome is written onto a lime ticket, then notes, then a full-width assignee routing register with initialed monograms, inline search, and softly lime-washed selected slips — so there is no cramped directory sidebar.
- Date picking is one accessible calendar popover (keyboard day/month movement, bounded dates, selected/current-day states, Escape and focus return, mobile bottom sheet) used by the masthead navigator, edit due date and finder range.
- Focus restoration is fixed for modal layers: the invoking control is captured before an `autoFocus` field moves focus, and restored once the layer closes; the task sheet opens focused on itself so its header actions never start with a focus ring, and the drawer now uses a slim printed folio rail (barcode + project/task label, inline outlined menu/close controls) with a true bottom sheet on narrow viewports.
- Fine-tuned copy per operator review: the finder subtitle and attributed-workday footnote and the completion dialog provenance footnote are removed.
- Shared task dialogs opened outside Tasks (for example from My Day) fall back to the existing material while still using the docket structure and every existing action.

## Functionality preservation

All existing queries, mutations, permissions, capability gates, pending/retry states, pagination, pagination counts, sorting, filters, history and read-only protections are unchanged. The Up next ticket reads and writes the same pin/Otto state as My Day; no second task state was introduced.

## Gallery contents

| Group | Files |
|---|---|
| Before / approved / final | `prototype-before-original.png`, `prototype-b-*.png`, `final-tasks-desktop-light.jpg` |
| Workspace | `final-tasks-desktop-dark.jpg`, `final-tasks-981-light.jpg`, `final-tasks-981-dark.jpg`, `final-production-shell-offline.jpg`, `final-history.jpg` |
| Details & evidence | `final-task-drawer-light.jpg`, `final-task-drawer-dark.jpg`, `final-subtask-move-menu.jpg`, `final-completion-evidence.jpg`, `final-completion-saved.jpg`, `final-evidence-preview.jpg`, `final-carryover.jpg`, `final-delete-confirmation.jpg` |
| Creation & dates | `final-new-task-docket.jpg`, `final-new-task-filled.jpg`, `final-edit-task-due-leaf.jpg`, `final-edit-task-due-picker.jpg`, `final-date-picker.jpg` |
| Search & focus | `final-finder-and-filters.jpg`, `final-finder-preset.jpg`, `final-finder-error.jpg`, `final-daily-focus-dialog.jpg` |
| Narrow layouts | `final-tasks-mobile-light.jpg`, `final-tasks-mobile-dark.jpg`, `final-mobile-drawer.jpg`, `final-mobile-create.jpg`, `final-mobile-finder.jpg` |
| States | `final-loading-state.jpg`, `final-error-state.jpg`, `final-empty-filtered.jpg` |

## Verification boundaries

- Preview pages with fixture data (`?preview-tasks`, `?preview-today`) were used for all capability-bearing task journeys: creating, editing, assignee search, subtask add/toggle/edit/move, completion with and without evidence, finder search/status/date filters, carryover, history and read-only details.
- The production shell was exercised through the built-in offline playground (`?offline`, local fixtures, no backend calls): navigation from My Day to Tasks, scoped styling, live focus/queue counts, creating a task and completing from the queue with automatic advancement. Live employee records were not mutated.
- The offline fixture lacks server capability payloads for its seed tasks; edit/lifecycle controls there correctly render only through the capability seam, so those flows were verified in capability-bearing preview fixtures and render/interaction tests.
- TestSprite authentication was checked separately and is blocked by an invalid or revoked API key; no setup/reset was attempted.
- CodeQL's pre-existing selected-file preview alert was resolved on this branch by reading the chosen image into a fresh local Blob before creating its object URL, and CodeQL no longer fails the PR.
- CodeRabbit reviewed the completed batch. Its finder-in-dialog calendar and Escape dirty-dialog questions were verified working in Chromium and tests (both calendars render inside the native dialog and select non-preset dates; Escape keeps the dialog open and shows discard confirmation; `defaultPrevented` is respected); the valid findings were fixed and covered: 40px touch targets, repeated dirty-close confirmation, dark notification-action contrast, Escape `defaultPrevented` coordination, and complete reduced-motion overrides (closing backdrop, focus plan disclosures, pressed-control transforms).

## Automated verification

- Companion `tsc --noEmit` and production build passed; `dist/assets` contains the bundled `InterVariable` woff2 referenced by `TrailInter`.
- Companion Vitest: 303 files / 2,487 tests passed (focused production suites, plus follow-up drawer/header and focus-trap tests: 36 tests in `TaskDetailsModal.render`, `paperTasks` and `modalFocusTrap.interaction`; final full run hit the known time-sensitive `adminTaskPagination` timeout once, which passed alone in 3.1s, and an earlier full run passed all 2,487).
- Root `npm run work-os:typecheck` passed.
- Companion/desktop contract files: 9 files / 45 tests passed.
- Full `npm run work-os:test` final run: 1,876 tests, 1,860 passed, 16 opt-in PostgreSQL skipped, 0 failed.

