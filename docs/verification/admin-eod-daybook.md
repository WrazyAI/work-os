# EOD Review: Daybook parity and verification

The approved Paper Trail redesign (Daybook, with Postroom's spacing) replaces the
queue table and report drawer of administration EOD Review. This list was written
from the shipped page before the rewrite. "How" says where each behaviour lives now.
The last column is filled in only from a check that ran.

## Parity checklist

**T** is an automated test, **B** a scripted Chromium check of the running page, **S** a
screenshot read by eye. All ran against the shipped page over the scripted backend.

| # | Behaviour the shipped page had | How the Daybook keeps it | Checked by |
| --- | --- | --- | --- |
| 1 | Awaiting review, Drafts, Changes requested, Approved, All; opens on Awaiting review | Status views in the toolbar | T, B |
| 2 | Counts ignore the status view and follow person and range | Same API counts; kept from any read of the same scope while a view loads | T, B |
| 3 | Person filter over the people directory | Shared searchable picker | B (keyboard) |
| 4 | Range filter: default 30 days, dot when changed, Escape / outside press / Done close it, focus returns | Same control with the shared calendar | T, B |
| 5 | Newest report day first; late submissions stay under their own day; undated last | `sortReportsNewestFirst`, unchanged | T |
| 6 | Deep link by report opens All, reaches back a year, opens that report | Same initial state in `ReviewPage` | T, B |
| 7 | Deep link by person filters to them; `reportsFrom` moves the start date | Same initial state | T, B |
| 8 | Selecting a report opens it; changing the view clears a stale selection | Selection is derived from the visible list; a linked report that is missing says so | T, B |
| 9 | Structured report: summary with its provenance, completed, in progress, next | Report section | S |
| 10 | Older Markdown report: counts, workday details, sections, notes, evidence disclosure | Report section; its filed evidence is under Evidence | S (light sample in dark theme) |
| 11 | Unrecognised text is still readable | Report section falls back to the filed text | T, S |
| 12 | Report context: workday details, recorded counts, notes on record | Report section, disclosure | S |
| 13 | Full record appendix with its row count, and the closing disclaimer | Report section, disclosure | T (parser), B |
| 14 | Evidence filed with the report, by source, with links, times and Loom | Evidence section, "Filed with the report" | S |
| 15 | Evidence recorded that day: thumbnails, source, summary, link, count, private frames | Evidence section, "Recorded that day", grouped by source | T, S |
| 16 | Expand an evidence frame; Escape closes only the frame | Same dialog | B |
| 17 | More evidence for the person | "See all evidence" | B |
| 18 | Recaps with status, evidence count, headline and detail; see all recaps | Recaps section | T, B, S |
| 19 | Versions with kind and time; raw report text | History section | T, S |
| 20 | Approve and Request changes, only while awaiting review, with an optional note | Decision bar and one confirmation dialog | T, B |
| 21 | Server refusals are shown (for example, reviewing your own report) | In the dialog, with the typed text kept | T, B |
| 22 | Success receipt naming the person; every admin read refreshed | Same notification and invalidation | T, B |
| 23 | Draft a report for a person and day; a filed report cannot be overwritten | Draft dialog with an existing-report check; server rule unchanged | T, B |
| 24 | After drafting, All opens with the new draft selected | Filters widen only as far as the new draft needs | T, B |
| 25 | Unresolved concerns for that person and day, opening People's concerns | Report heading | T, B |
| 26 | Loading, empty and failed reads | Inside the notebook, with Retry | T, B, S |
| 27 | Masthead refresh re-reads this page only | Unchanged prefixes | T (key coverage), B (refresh) |

New with the approved direction: report-day navigation, previous and next, notes and
manager text kept per report and decision, an optional manager version (the API already
accepted one), and recap provenance, employee notes and recorded activity.

## What was checked

- **Widths:** 1440, 1280, 1043, 981, 820, 768, 390 and 360px, plus 720x450 (1440x900
  at 200% zoom), each in light and dark with very long content. On the list, all four
  sections with every disclosure open, and both dialogs: no page overflow, no clipped
  label, no control under 40px, no text under 4.5:1 contrast, decision actions on screen.
- **Rapid use:** eleven arrow presses in a row land on the right report and make at most
  two reads. Quick section and view changes settle on the last one. A slow approval never
  moves a reviewer who has opened another report. Slow evidence shows a placeholder,
  never the previous person's records. Stepping through reports produced no layout shift.
- **Writes:** double clicks send one decision or one draft. Refusals keep the typed text.
- **Motion:** every entrance, exit and state change on the page runs between 90 and
  200ms; with reduced motion nothing animates.
- **Keyboard:** tab order, arrow keys in the queue, days and sections, focus held in
  dialogs and returned after them, Escape back to the queue row.
- **Console:** no errors or warnings apart from the refusals the checks provoke.

## Found and fixed on the way

- The shared person picker never focused its search field the first time it opened, on
  this page and on Tasks. It now does.
- A fast double click could send two draft requests.
- Opening a dialog on a narrow screen dropped the pinned decision bar.
- CodeRabbit reported eight minor findings. All were valid and are fixed: links ending
  in a bracket, focus on an off-screen day, Last 30 days after midnight, a late draft
  closing a newer dialog, a revisited report reopening its old section, a manager
  version missing until the refresh, a decision counted twice, and one test that
  depended on the time zone.

## Not verified

- A signed-in workspace with real reports. No real report was opened, drafted or decided.
- An installed Windows or macOS build. The day summary uses Georgia, which this Linux
  browser replaces with a similar serif.
- A screen reader.
- TestSprite: its key was reported revoked, and nothing was reset without permission.
- Saved Portrait Studio portraits. That work is not merged, so the page shows the
  established patterned initials through the same shared component.
