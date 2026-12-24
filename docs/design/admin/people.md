# Administration people and person record

**Use when:** Changing the roster, person drawer, mappings, workdays, or arrangement review.

**Owns:** Coverage facts and named destinations from a person record.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing arrangements or approval: [Profile, connected accounts, and work arrangements](../areas/profile-and-schedule.md).
- Changing report destinations: [Administration EOD review](eod-review.md).
- Changing recap destinations: [Admin Otto tools and decisions](otto.md).

**Implementation starting points:** [PeoplePage.tsx](../../../desktop/work-os-companion/src/admin/PeoplePage.tsx) for data and the record, [PeopleIndex.tsx](../../../desktop/work-os-companion/src/admin/PeopleIndex.tsx) for the team list, and [people.css](../../../desktop/work-os-companion/src/admin/people.css).

## People and person record

**People** is an index: everyone on the left, the chosen teammate's day on the
right, and one Open record action into the person drawer. It uses the docket
shell shared with Tasks, EOD Review, and Evidence. Each row carries the
portrait or initials, name, role, and shift state. The day shows recaps,
completed tasks, evidence, schedule, latest recap, EOD report, and email from
the already loaded team record, so choosing someone never sends a request. A
missing value is a dash, never an invented state.

The cover's paper follows the person's place in the full team, so filtering
does not recolor anyone. It is decoration, never a status, and a portrait
appears only when that person saved one. Search and role sit above the
attendance filters, which carry their own counts. If a filter hides the chosen
person, the first match shows; clearing the filter returns to the choice. The
list is one tab stop with Up, Down, Home, and End. At 600px and below it becomes
a strip above the day.

A failed first load names the error and offers Retry. A failed refresh keeps the
last team on screen, says so, and offers Retry.

**Record tabs.** The drawer opens on Today and splits the record into Today,
Workdays (schedule and recent workdays), Reports, Activity (engagement and
evidence), and Profile (mappings, role, and concern detection). A work
arrangement waiting for a decision appears first on Today and keeps its receipt
there; a settled one sits in Workdays. The drawer is where a mapping or role is
set.

**Person record.** The drawer's Today record reads status now, observed time,
Recaps (ready interval recaps recorded today), Completed tasks (tasks completed
today), Evidence (today's evidence), and EOD (the day's report status, or a
dash when no report exists). Today’s Recaps measure opens Admin Otto on its Recaps tab,
Completed tasks opens Tasks & Recaps filtered to the person in the Completed view, Evidence
opens Evidence filtered to the person, and EOD opens that day's report in EOD
Review. Recent workdays is one row per day with that day's observed session
time and recap count. The Recaps section lists that day’s recaps, and `View all recaps`
opens Tasks & Recaps on its Recaps view filtered to that person;
every report row opens its report in EOD Review with the person filtered, and
`View all reports` opens the same filtered queue. A value with no record stays
a dash, and an outstanding EOD is never turned into a second status. Today's
measures sit in a three-column grid at the wide drawer class and two columns
at narrow widths; a measure with a destination underlines its value, while a
value with no record stays a quiet fact.

**Concern ledger.** The People masthead carries one Concerns entry beside Ask
Otto. It is calm green/grey with no unresolved concerns, amber for one to nine,
and red for ten or more. It opens a day-banded ledger of employee exceptions
rather than a card grid; Pending is the actionable queue and Resolved is the
decision history. Pending reads the open-concern record in one bounded 500-row read and
names any truncation honestly; Resolved defaults to the last 30 days with
30/90/180-day options. Search by person and a type filter narrow
the rows without changing the status counts. Each row names the time, the
issue, the teammate, and one Resolve action; the evidence disclosure shows the
schedule, clock-in, last Worktivity sample, recap counts, and EOD status. A
resolved row names the administrator and the time, or says the concern was
superseded by a newer stage. A concern whose condition clears stays pending
with a quiet `Condition cleared` note until an administrator resolves it. The
People rail row keeps the roster as its destination and carries the count as a
separate Concerns control; the masthead entry and the notification View lead
to the same ledger. A person record whose employee has unresolved concerns
carries the same toned count beside the drawer's close control; it opens the
ledger filtered to that person, with the filter named and reversible above the
day bands. A single EOD report carries the same flag for that person's
concerns on the report's day, so the review record names the day's exceptions
without leaving the document.

**Concern detection.** The person record carries one quiet control:
**Detect attendance, recap, and EOD concerns**. Unchecking it excludes the
person from the concern sweep and resolves their pending concerns with an
explicit `Excluded from concern detection` history entry; resolved rows stay
readable. The roster role line names an excluded person, and re-checking the
control restarts detection without reopening an old concern.

**Delivery and presence.** The drawer's seven-day Engagement section answers
whether scheduled prompts reached the person and what they did next. A
three-row ledger (Recap, EOD, Morning plan) carries Shown, Opened, Done, and the
latest event. Done is the domain outcome — reviewed recaps, submitted EOD
reports, and confirmed morning plans — never another event count. Below the
ledger, Notifications (bell opens and reads), Otto (open now and visible time),
and Morning plan (confirmed days) stay quiet facts rather than scores. One
quiet line names the last bell open, the last Otto heartbeat, and the plan
origin mix (self-authored, AI-drafted, accepted suggestion, mixed,
unclassified); delivery failures are named only when they occurred. A zero is
a real zero: no record reached the person in the range.
