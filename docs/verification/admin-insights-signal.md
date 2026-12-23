# Admin Insights: Signal

Parity checklist, written before the redesign from the Control room that shipped
in 0.5.77, the design study on `main`, and the approved Signal prototype. The
evidence for each line is recorded at the end of this file.

## What the page did before, and where it lives now

| Before | Now |
|---|---|
| Range 7 / 30 / 90 days, person filter, incoming person focus | Same controls. The filter searches, and an unknown person is named as unavailable |
| Generated time, masthead refresh | Same. Refresh also covers records opened from the page |
| Completed tasks with change against the earlier period | Signal headline and comparison, for all four metrics |
| Planned items completed, active employees, late count | Summary strip |
| Reports submitted, approved, returned | Summary strip and the Reports metric |
| People by day or week, four measures, tooltip, range total | Team activity. Adds arrow keys and earlier/later paging |
| Completed tasks and plan rate beside each name | Same |
| Needs a look | Follow-up, each line opening the people or tasks behind it. Unrecognised lines from the server still show |
| Next | Under Follow-up |
| Check-in types | Check-in types, with shares |
| Time worked, split by teammate | Session time on the Signal chart, and Trends |
| Plan reliability: planned items, on time, people with recorded work | Trends |
| Person record table: tasks, late, check-ins, plan, reports, evidence, tracked, last activity | People, sortable and searchable |
| Person panel: facts, plan, last days, sessions to correct | Employee record, by selected day or week or the full range |
| App and site context, evidence counts | Apps & sites, by employee, with the team summary as a choice. Evidence is split into Worktivity and other sources, which is what the server counts |
| Loading, empty, error with retry | Same, plus a notice when a refresh fails and older figures stay up |

## Rules the page must keep

- Tasks completed, check-ins and reports count the whole period. The chart and
  matrix hold workdays. Anything the bars leave out is stated beside the total.
- Session time is workdays only, clock-in to clock-out without pauses. It never
  mixes with app and site time, and neither one says that work was finished.
- Submitted counts reports awaiting review and approved. Returned is separate.
- No recorded session, a zero count, and figures the server did not send read
  differently.
- A comparison is made only when the earlier period has records.
- Late, planned, approved, returned and app time exist per person for the whole
  period only, so they are never shown against a single day or week.
- A figure is a link only when the records behind it can be opened.

## Evidence, 2026-12-23

Run it from `desktop/work-os-companion`, then open
`/?preview-admin&section=insights`:

```sh
npm run dev -- --port 5345 --host 127.0.0.1 --strictPort
```

Everything below ran in Chromium against the scripted backend. Its totals are
counted from the same dated rows it lists. No real account or record was used.

| Check | Result |
|---|---|
| Accuracy | 128 displayed totals compared with the dated records behind them, for everyone and one person over 7, 30 and 90 days: headline, bars, people, grid, apps. No mismatches |
| Interaction | 36 checks: metric, day and week, highlight, keyboard, record, source, four owning pages and back, focus, rapid switching. All pass |
| Layout | 1440, 1280, 1043, 981, 820, 768, 390 and 360 px, all sections and the record: no sideways scroll, clipped text or colliding labels |
| Accessibility | Text contrast in light and dark, press areas, control names and 200% zoom. Focus stays in the record and returns on close. No movement with reduced motion |
| States | Dense, sparse, empty, first period, no daily series, loading, slow, first read failed, refresh failed, no permission, 64 people, very large values |
| Reads | One to open the page; none for a metric, day or highlight. Session time and Trends add one for the earlier period. Records load when opened |
| Speed | 64 people over 90 days: 130 to 290 ms per control in an unoptimised development build |
| Review | Two CodeRabbit passes. The first had nine findings, all fixed. The second had fifteen: fourteen fixed, and one explained on the page (a check-in sent after midnight on an overnight shift counts on the day the shift began and is listed on the day it was sent, because the list shares its query with Otto). Tests cover skipped rows between batches, false zero bars, changed check-in text, the EOD Review filter and lost focus |
| Release build | The preview backend and its sample records are absent from the output |

Walkthrough: [insights-walkthrough.mp4](admin-insights-signal/insights-walkthrough.mp4).

| | |
|---|---|
| ![Signal](admin-insights-signal/signal-1440.png) | ![Signal, dark](admin-insights-signal/signal-dark-1440.png) |
| ![One employee](admin-insights-signal/person-1440.png) | ![Employee record](admin-insights-signal/record-1440.png) |
| ![Records behind a figure](admin-insights-signal/source-1440.png) | ![Team activity](admin-insights-signal/matrix-1440.png) |
| ![Trends](admin-insights-signal/trends-1440.png) | ![People](admin-insights-signal/people-1440.png) |
| ![Apps and sites](admin-insights-signal/apps-1440.png) | ![About 1000 px](admin-insights-signal/signal-1000.png) |
| ![Phone](admin-insights-signal/signal-390.png) | ![Phone, dark](admin-insights-signal/signal-dark-390.png) |

## Not covered

- Real records, a signed-in session, and installed Windows or Mac builds.
- A server without the optional `source` filter still works. It takes a few more
  reads to list tasks or check-ins.
- Listing tasks and check-ins needs an administrator. A manager sees the count
  and a plain explanation with a link to the owning page.
- Tasks and People have no date filter, so links there open on the person.
