# EOD Review: Daybook parity and verification

The approved Paper Trail redesign (Daybook, with Postroom's spacing) replaces the
queue table and report drawer of administration EOD Review. This list was written
from the shipped page before the rewrite. "How" says where each behaviour lives now.
The last column is filled in only from a check that ran.

## Parity checklist

| # | Behaviour the shipped page had | How the Daybook keeps it | Checked by |
| --- | --- | --- | --- |
| 1 | Awaiting review, Drafts, Changes requested, Approved, All; opens on Awaiting review | Status views in the toolbar | |
| 2 | Counts ignore the status view and follow person and range | Same API counts; kept from any read of the same scope while a view loads | |
| 3 | Person filter over the people directory | Shared searchable picker | |
| 4 | Range filter: default 30 days, dot when changed, Escape / outside press / Done close it, focus returns | Same control with the shared calendar | |
| 5 | Newest report day first; late submissions stay under their own day; undated last | `sortReportsNewestFirst`, unchanged | |
| 6 | Deep link by report opens All, reaches back a year, opens that report | Same initial state in `ReviewPage` | |
| 7 | Deep link by person filters to them; `reportsFrom` moves the start date | Same initial state | |
| 8 | Selecting a report opens it; changing the view clears a stale selection | Selection is derived from the visible list; a linked report that is missing says so | |
| 9 | Structured report: summary with its provenance, completed, in progress, next | Report section | |
| 10 | Older Markdown report: counts, workday details, sections, notes, evidence disclosure | Report section | |
| 11 | Unrecognised text is still readable | Report section falls back to the filed text | |
| 12 | Report context: workday details, recorded counts, notes on record | Report section, disclosure | |
| 13 | Full record appendix with its row count, and the closing disclaimer | Report section, disclosure | |
| 14 | Evidence filed with the report, by source, with links, times and Loom | Evidence section, "Filed with the report" | |
| 15 | Evidence recorded that day: thumbnails, source, summary, link, count, private frames | Evidence section, "Recorded that day", grouped by source | |
| 16 | Expand an evidence frame; Escape closes only the frame | Same dialog | |
| 17 | More evidence for the person | "See all evidence" | |
| 18 | Recaps with status, evidence count, headline and detail; see all recaps | Recaps section | |
| 19 | Versions with kind and time; raw report text | History section | |
| 20 | Approve and Request changes, only while awaiting review, with an optional note | Decision bar and one confirmation dialog | |
| 21 | Server refusals are shown (for example, reviewing your own report) | In the dialog, with the typed text kept | |
| 22 | Success receipt naming the person; every admin read refreshed | Same notification and invalidation | |
| 23 | Draft a report for a person and day; a filed report cannot be overwritten | Draft dialog with an existing-report check; server rule unchanged | |
| 24 | After drafting, All opens with the new draft selected | Filters widen only as far as the new draft needs | |
| 25 | Unresolved concerns for that person and day, opening People's concerns | Report heading | |
| 26 | Loading, empty and failed reads | Inside the notebook, with Retry | |
| 27 | Masthead refresh re-reads this page only | Unchanged prefixes | |

New with the approved direction: report-day navigation, previous and next, notes and
manager text kept per report and decision, an optional manager version (the API already
accepted one), and recap provenance, employee notes and recorded activity.
