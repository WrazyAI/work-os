# Admin Evidence: Casefile parity and verification

The approved Paper Trail redesign (Casefile by default, Cabinet as the employee view)
replaces the page body, record list, recap ledger, coverage sheet, connections and
record drawer of administration Evidence. The list compares the shipped page before the
rewrite with the page now. The last column names a check that ran.

## Parity checklist

**T** is an automated test, **B** a scripted Chromium check of the running page, **S** a
screenshot read by eye, **C** read in the code only. The browser checks ran the shipped
page over a scripted backend with invented records.

| # | Behaviour the shipped page had | Where it lives now | Checked by |
| --- | --- | --- | --- |
| 1 | Records and activity recaps kept apart | Records and Recaps sections | T, B |
| 2 | Search, person, not attributed, source, dates, disputed only | One toolbar shared by every section that can answer the filter | T, B |
| 3 | Kind filters with server counts | Row under the toolbar | T, B |
| 4 | Date presets and any custom range; no 14-day bound | Shared range popup, checked to 90 days | B |
| 5 | Records grouped by evidence day; calls grouped by hour | Queue; groups fold open | T, B |
| 6 | 500-record read, 20,000-row count cap, Show more | Same limits, each stated on the page | T, B |
| 7 | Call direction, outcome and duration; email content; assigned-only context | Reading pane and record drawer | T, S |
| 8 | Previous and next record | Reading pane and drawer | B |
| 9 | Provider volume and daily volume | Activity section, which follows the filters | B |
| 10 | Employee-by-day coverage, day navigation, drill-in | Coverage; a count opens that person and day, and Back returns to the cell | T, B |
| 11 | Record drawer: deal, attribution, provider record, provenance, artifact link, event id | Same fields in the same drawer component | T, B, S |
| 12 | Frame rules: own frame, disputed or flagged with a reason, deleted, restricted | Drawer; same endpoints and server rules | T, B |
| 13 | Recap status, headline, detail, gaps, evidence, review provenance, awaiting-review filter | Recaps | T, B, S |
| 14 | GitHub state, workspace, mapped accounts, last event, map and backfill | Connections | T, B |
| 15 | Repository list, webhook state, add and remove, manual setup without a token | Manage repositories | B |
| 16 | GoHighLevel state, sync coverage, load names, map and backfill | Connections | T, B |
| 17 | Read-only and failed writes explained | Connections | B |
| 18 | Loading, empty, failed and stale reads; page refresh | Every section, with Retry | T, B |
| 19 | Links from Overview (disputed and day), People (person with GoHighLevel), EOD Review (person) and Insights (person and date range) | Same focus contract, followed by clicking the real buttons | B |
| 20 | Links from Tasks, notifications and activity | Same focus contract | T for activity and notifications; C for Tasks, whose sample tasks have no provider activity |

## What changed on purpose

- Records run newest first inside a day.
- An administrator's own frame loads after **View frame** instead of as soon as the
  record opens. The queue, folders and reading pane never request a frame.
- GitHub bots are no longer offered a person in the companion. The web page already
  excluded them.
- Removing a repository webhook asks a second time.
- Mapping queues list every waiting account; they used to stop at 12 without saying so.
- One person's activity now opens that person's evidence. It used to open the team's.
- Following the same link again applies its filters again.
- A call whose direction is unknown is no longer labelled outbound.
- The fixed 14-day chart is replaced by Activity, which follows the chosen dates.
- "Unattributed" now reads "Not attributed".

## Server change

`GET /api/work-os/evidence` accepts `folders=1`, which adds per-person source and kind
counts to the existing summary. It uses the same authorization, filters and row cap, so
the Cabinet needs one read instead of one per employee. No migration.

## What was checked

- **Browser behaviour:** 249 checks passed, none failed: rapid pointer and keyboard
  selection, combined filters, folders with scroll and focus restored, coverage drill-in,
  frame rules, mapping, repositories, deep links, unusual payloads, failed, stale and
  read-only states, reduced motion.
- **Widths:** 1440, 1280, 1043, 981, 820, 768, 390 and 360px across all views and the
  drawer: no sideways overflow or clipped control. 200% zoom was checked on Records only.
- **Contrast:** eight views in both themes; the lowest text contrast was 5.57:1 light and
  5.63:1 dark.
- **Tests:** full companion suite, 3,193 tests, on the merge with Insights Signal. Two failed on the first run because they
  described the old layout, and passed after being updated. 88 evidence, route-contract, static and release-gate
  tests passed. Companion and Work OS typechecks and the companion production build passed.

- **Review:** one CodeRabbit pass, nine minor findings, all fixed; five have regression
  tests.
- **Production build:** contains none of the preview's sample records. The administration
  preview used to be bundled with the app, though only development could open it. It is
  now left out of the build.

## Not checked

- Real provider data, real screenshots, or live mapping, webhook and backfill writes.
- An installed Windows or Mac build.
- The full Work OS server suite locally; it is left to the pull request's checks.
- TestSprite. Its stored projects run against the deployed app, which does not have this.

## Screens

Invented people and records throughout.

| | Light | Dark |
| --- | --- | --- |
| Records | ![Casefile](admin-evidence-casefile/casefile-1440.webp) | ![Casefile, dark](admin-evidence-casefile/casefile-1440-dark.webp) |
| Employees | ![Cabinet](admin-evidence-casefile/employees-1440.webp) | ![Cabinet, dark](admin-evidence-casefile/employees-1440-dark.webp) |
| Coverage | ![Coverage](admin-evidence-casefile/coverage-1440.webp) | ![Coverage, dark](admin-evidence-casefile/coverage-1440-dark.webp) |
| Connections | ![Connections](admin-evidence-casefile/connections-1440.webp) | ![Connections, dark](admin-evidence-casefile/connections-1440-dark.webp) |

[Open folder](admin-evidence-casefile/folder-1440.webp) ·
[Recaps](admin-evidence-casefile/recaps-1440.webp) ·
[Record](admin-evidence-casefile/record-1440.webp) ·
[Dates](admin-evidence-casefile/dates-1440.webp) ·
[1000px](admin-evidence-casefile/casefile-1000.webp) ·
[390px](admin-evidence-casefile/casefile-390.webp) ·
[390px folders](admin-evidence-casefile/employees-390.webp) ·
[390px dark](admin-evidence-casefile/casefile-390-dark.webp)
