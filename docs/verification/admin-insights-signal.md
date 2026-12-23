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
| App and site context, evidence by source | Apps & sites, by employee, with the team summary as a choice |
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
