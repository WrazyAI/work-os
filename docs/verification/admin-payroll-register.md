# Admin Payroll: Register and Timecard parity and verification

The approved Paper Trail redesign replaces the Companion's administration Payroll
page: **Register** for the list and **Timecard** for one audit. It also retires the
`&ledger` design study that lived beside it. Parity was written from the shipped
page before the rewrite. The last column lists only checks that ran.

**T** is an automated test, **B** a scripted Chromium check of the running page over
the scripted backend, **S** a screenshot read by eye.

## Parity checklist

| # | Behaviour the shipped page had | Where it is now | Checked by |
| --- | --- | --- | --- |
| 1 | Every retained audit across periods, newest first, 50 to a page | Register rows, same API, order and cursors | T, B |
| 2 | Employee search, review status and period filters; Clear filters | Search, status pills with whole-record counts, Period panel | T, B |
| 3 | Period filter is inclusive and matches overlapping audits | Same parameters through the shared calendar, with pay-period shortcuts and Clear | B |
| 4 | Status, analysis state, revision and hours for each row | Row status chip; hours labelled Estimate or Approved; none while running or failed | T, B |
| 5 | Three-step delete, its cancel paths, and which audits offer it | Same control; the row does not move while armed | T, B |
| 6 | New audit: eligible people, window rules, 31-day limit, future dates blocked | New audit panel; search now covers every roster page | T, B |
| 7 | One request key per person and window while a retry is pending | Unchanged, plus one send per press | T, B |
| 8 | Report identity check for workspace and employee | Unchanged | code read |
| 9 | Running audit shows progress only; superseded hours stay hidden | Cover, progress and skeleton; the Register hides them too | T, B |
| 10 | Cancel, retry, re-analyze; failure and stale notices | Review card | B; stale notice by code read |
| 11 | Payable, recorded and excluded minutes by period and day | Hours: total, chart, and a table of the day beside the period | T, B |
| 12 | Findings with bounded resolutions; immediate totals; rollback on refusal | Findings and the review panel | T, B |
| 13 | Findings closed when their evidence changes under the reviewer | Unchanged | code read |
| 14 | Excluded by rule, with intervals, minutes and frames | Excluded | T, S |
| 15 | Guarded frames, reason, full screen, arrow keys, Escape layers | Evidence and the frame dialog | T; Escape in B |
| 16 | Daily breakdown with sessions, minutes and the day's findings | Daily, opened from the chart's selected day | B, S |
| 17 | Weekly briefs with grounding, open items, limits and sources | Briefs | T, S |
| 18 | Apps and activity distribution | Apps | S |
| 19 | Approval guards, revision check, confirmation, receipt; reopen needs a reason | Review card and one confirmation dialog | T, B |
| 20 | Payroll use attestation, independent of approval | Payroll use card | B |

New: approved-hours total, previous and next audit, return to the same filter,
scroll position and row, and a warning when the chosen person and window already
have an audit.

## The approved-hours figure

- The server returns `approvedMinutes` with the audit list. It sums the live approval
  of each approved audit for the search and period. It ignores the status filter and
  the page, and leaves out hidden audits.
- One audit exists per person and window, partial windows cannot be approved, and
  standard windows do not overlap, so hours cannot be counted twice.
- Until the server is deployed, the Companion reads every approved page and sums it.
  If that read fails the figure is a dash with Retry, never a partial sum.

## What ran

- Browser: 82 scripted checks over eleven flows, including totals against row sums,
  counts against rows, decisions, approval, reopen, payroll use, delete, rebuild,
  refused writes, failed and empty reads, keyboard only, and reduced motion. No page
  errors.
- Widths 1440, 1280, 1043, 981, 860, 768, 390 and 360 over ten views each, split
  between light and dark: no overflow, clipped text or target under 40px.
- Text contrast at 1280px: lowest 5.57:1 light and 6.37:1 dark.

Faults found this way and fixed: a fast double press sent New audit twice (and could
have for four other writes), a phone section heading landed under the sticky tabs, and
the existing-audit warning sat below the fold.

Code review then found, and tests now cover, a page still loading that could reopen a
report after the reader left it, and an existing-audit check that read only the first
page. Returning after walking to another page now also brings that audit into view.

## Not checked

- A live server, real payroll records, or an installed Windows or Mac build. Every
  write went to the scripted backend.
- PostgreSQL-only payroll tests, which need a disposable database.
- TestSprite, a screen reader, and browsers other than Chromium.

## Open it

`npm --prefix desktop/work-os-companion run dev -- --port 5341 --host 127.0.0.1 --strictPort`,
then `/?preview-admin&section=payroll`. Add `&state=` with `dense`, `large`, `sparse`,
`empty`, `loading`, `error`, `readonly`, `legacy` or `rebuilding`, and `&theme=dark`.
Nothing leaves the page. The preview is development-only and is not in a build.
