# Employee recaps: full evidence, one page, one reminder destination

Approved by the operator on 2026-12-26. Desktop companion first; the web app
keeps its recaps under Today.

## Problem

- An employee reviewing a recap sees only what the recap writer cited: at most
  eight recorded items. The rest of the GitHub and GoHighLevel activity in that
  window is invisible, so a gap cannot be told apart from an empty hour.
- The recap card in Otto is too small for the full record.
- Recap reminders open the in-app Otto or just expand the floating one, not the
  recaps that need a decision.

## Design

**One page.** The employee Tasks page becomes **Tasks & Recaps** with the same
two-tab switch administration uses. Tasks keeps its contract. Recaps is the
shared ledger and reading panel, holding only the signed-in person's recaps: no
person picker, names, or calendar. The page can confirm or correct a recap,
because a page that says "Awaiting review" must offer the review.

**Every recorded event.** Opening a recap reads
`GET /api/work-os/me/activity-intervals/:id/evidence`. It returns the recap and
every GitHub and GoHighLevel event recorded for that person in its window, each
marked `used` when the recap cites it. A cited event that can no longer be read
stays in the list. The person comes from the session, never the request;
another person's id answers 404. Organization switches still apply, email
excerpts are never sent, and a failed source is reported as failed, never as
empty. Nothing is written, so an older recap shows what it missed without being
rewritten.

**View in app.** Each recap in floating Otto has `View in app`, which opens that
recap on the page. An administrator's does too: the button sits in Otto's
employee view, and the administration ledger is read only.

**Reminders.** The bell row, the `Your recap is ready` flyout, the Windows
notification, and the reminder floating Otto shows over Administration all open
floating Otto on Recaps with the unapproved filter on, showing it if hidden. One
event, `avatar://open-recaps`, carries all of them. Over Administration, Otto
switches to the employee view first, because the queue lives there. Outside the
desktop shell, where there is no floating window, they open the page.

**Wording.** `Inferred from your screenshots` becomes `Inferred from your
recorded activity`.

## Checks

Server: own person only, cited marking, switches, failure state. Companion:
page switch, exact-recap opening, confirm and correct, loading, empty, error,
dense, keyboard, and narrow states, and every reminder path. Rendered at desktop
and narrow widths.
