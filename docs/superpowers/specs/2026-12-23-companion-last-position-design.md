# Companion keeps its page on refresh and its mode across launches

**Status:** Approved by the operator on 2026-12-23, then revised the same day:
reopening starts on home instead of the last page.

## Problem

- Refreshing the companion always returned to My Day or Overview.
- The mode was already saved, but every mode change saved it. Opening a recap,
  EOD or overdue reminder from administration moves the app to the employee
  side, so it also replaced the administrator's saved choice. The next launch
  then opened in the employee workspace.

## Behavior

- A refresh returns to the same mode and page once the splash clears, even when
  a reminder had moved the app to the other mode.
- Quitting and reopening starts on that mode's home, My Day or Overview, in the
  last chosen mode.
- Closing the window hides it to the tray and counts as closing the app: it
  returns to home, in the last chosen mode, while out of sight. It keeps the
  page when something is unfinished: a setup or welcome still playing, an open
  panel or dialog, a changed field that still holds its value, an unsent review
  note, unsaved profile changes, work in progress, a
  pending approval, or audio playing or recording. Minimizing changes nothing.
- Only a deliberate switch (sidebar, title-bar menu, page header, Otto's view
  switch) changes the saved mode. Reminders and record links never do.
- The page includes its tab: employee Tasks views, administration People
  Concerns, Tasks & Recaps, and the open Settings page. Dates, filters, open
  drawers and drafts are not restored.
- Signing out forgets the page and keeps the mode.
- A crash of the main window also forgets the page, so reloading never returns
  to a page that cannot open.

## Storage

Device-local and best effort. It is a view preference, never authorization.

| Key | Store | Holds |
|---|---|---|
| `work-os.workspace-mode` | local | Last deliberately chosen mode |
| `work-os.workspace-mode` | session | Mode on screen now; survives a refresh, not a restart |
| `work-os.last-position` | session | Page for each mode; survives a refresh, not a restart |

Unknown, retired or gated pages fall back to My Day and Overview. The boot
order in `bootSurface` is unchanged, so role, setup and the administration
context still decide what may open.
