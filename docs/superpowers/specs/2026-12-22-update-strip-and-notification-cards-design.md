# Update strip and notification cards

**Status:** Approved by the operator on 2026-12-22 from the interactive mockup.

## Problem

Employees missed app-update notices. Four causes, all in the shared pop-up
stack:

1. The update card sat behind every transient receipt.
2. A fourth standing card silently evicted the oldest one, often the update.
3. Closing an "available" card removed it for the rest of the session.
4. Nothing announced an update while the window was hidden in the tray.

Installing also took two separate decisions: download, then update.

## Update strip

- A lime Paper Trail strip directly under the title bar, in layout flow, on
  every page of both workspaces. It is not a pop-up card, so cards can neither
  cover nor evict it. Modal dialogs still take precedence.
- Ready copy: `Update X is ready` / `Work OS will close and reopen. Your saved
  work stays put.` Actions: `Restart and update`, `Later`.
- `Later` collapses it to an `Update ready` tab in the title bar. The tab stays
  until the update installs; pressing it reopens the strip.
- The strip returns 20 hours after `Later`, so it is back for the next workday
  even when that day starts a little earlier. Three days after the first update
  this install ignored, `Later` is no longer offered. Nothing ever restarts
  Work OS on its own.
- The three-day clock belongs to the installed version, not the offered one, so
  a steady stream of releases cannot reset it. It lives in device storage.
- `Restart and update` keeps the existing unsaved-profile guard.

## Download

- With automatic checks on, a found update downloads quietly. Settings shows its
  progress; the strip appears once the installer is ready.
- A quiet download that fails retries on the next 20-minute check. After three
  failures in a row the strip says so and offers `Try again`.
- With automatic checks off, nothing downloads unasked: a manual check raises the
  strip with `Download update`, and progress shows in the strip.
- A failed install returns to the strip with the reason and `Try again`.
- A background re-check of a pending update never makes the strip flicker.

## Hidden window

When an update is ready, the strip is due, and the main window is hidden or
minimised, one system notification goes out per version, never more than one a
day. Pressing it opens Work OS. A snoozed update stays quiet.

## Pop-up cards

- One Paper Trail card on every page, light and dark, in the lower-right corner,
  listed in full instead of stacked behind each other.
- The corner belongs to Otto first: cards rest above the closed launcher, and
  beside an open chat sheet or side panel. At 560px and below they stay at the
  top, clear of the bottom navigation.
- Failures and warnings stay until closed. Standing notices are never evicted.
  Confirmations clear after 6 seconds, information after 7, and either gets 10
  when it carries an action. Hover or keyboard focus pauses them.
- Unhandled runtime errors still clear after 10 seconds: nobody can act on them,
  and the 200px floating companion must not be covered indefinitely.
- At most four cards show, or three in windows under 760px high, keeping all but
  one place for standing notices. `Show N more` reveals the rest; `Clear all` closes
  everything that can be closed once three or more cards are up.
- The provider API used by about 100 callers is unchanged.

## Out of scope

The bell, notification panel, and sidebar (a separate change owns them), Rust
commands, server behaviour, and version numbers.

## Rollout note

People on earlier builds still see the old card for the update that delivers
this.

## Build order

1. `updateNotice.ts`: pure snooze, deadline, alert, and phase rules, with tests.
2. `useUpdaterFlow.ts`: quiet download, retry, and notice state instead of cards.
3. `UpdateStrip.tsx`, the title-bar tab, and frame offsets.
4. `NotificationFlyouts.tsx` and its styles; remove the Tasks-only overrides.
5. Rendered checks, design guide, changelog, and release queue.
