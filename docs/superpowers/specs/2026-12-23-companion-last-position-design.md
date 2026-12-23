# Companion remembers its last page and mode

**Status:** Approved by the operator on 2026-12-23.

## Problem

- Refreshing the companion always returned to My Day or Overview.
- The mode was already saved, but every mode change saved it. Opening a recap,
  EOD or overdue reminder from administration moves the app to the employee
  side, so it also replaced the administrator's saved choice. The next launch
  then opened in the employee workspace.

## Behavior

- A refresh returns to the same mode and page once the splash clears, even when
  a reminder had moved the app to the other mode.
- A fresh launch opens the last chosen mode, on the last page used in it.
- Only a deliberate switch (sidebar, title-bar menu, page header, Otto's view
  switch) changes the saved mode. Reminders and record links never do.
- The page includes its tab: employee Tasks views, administration People
  Concerns, Tasks & Recaps, and the open Settings page. Dates, filters, open
  drawers and drafts are not restored.
- Signing out forgets the page and keeps the mode.
- A crash of the main window also forgets the page, so restarting always leads
  away from a page that cannot open.

## Storage

Device-local and best effort. It is a view preference, never authorization.

| Key | Store | Holds |
|---|---|---|
| `work-os.workspace-mode` | local | Last deliberately chosen mode |
| `work-os.workspace-mode` | session | Mode on screen now; survives a refresh, not a restart |
| `work-os.last-position` | local | Last page for each mode |

Unknown, retired or gated pages fall back to My Day and Overview. The boot
order in `bootSurface` is unchanged, so role, setup and the administration
context still decide what may open.
