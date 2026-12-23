# Companion Overview design review

> This is the review of the earlier signal board. The shipped page is now
> Dispatch: see [Dispatch verification](admin-overview-dispatch.md). The board
> described here opens with `&original` and the first prototype with `&triage`.

Baseline 7c7f18a4, Windows Nightly 0.5.69 source. Chromium, 1440 × 940, 1024 × 940 and 390 × 844, both themes. Synthetic data only.

## Findings by operator impact

- **Data and clarity.** A standing warning reported a ten-hour-old snapshot while the headline said “just now”. The timestamp compares generatedAt to itself. The preview fixes generation at 09:42 UTC. Today's final series point had 4 outcomes versus 6 in the summary, and 5 recaps versus 24. These discrepancies concern the fixture. The age calculation also runs on the connected path. A refresh error replaces cached content in OverviewPage. Never interpret an unavailable source as a clear queue.
- **Hierarchy and density.** The headline identifies a disputed record but offers no action. At desktop height, the entire first screen ends inside Observed time, before the actionable queue. On narrow screens the four stacked measures push even the trend below the fold. Keep one board and the employee Insights typography and disclosure rhythm. Give the operator a short path from the issue to its owning workspace.
- **Interactions.** The dispute opens Evidence at section level. Outcomes opens Tasks, with open tasks selected. The links promise more precision than their targets. The person row opened Amara's drawer. The workspace menu, bell and Otto Recaps restored focus on Escape. Leaving a section via a row removed its trigger. The preview employee switch is a no-op. In App.tsx the masthead and profile switch require the session admin role and pass the profile leave guard. The reverse switch requires a mapped workday. The overview API independently calls requireWorkOsAdmin with organization and authorization headers. No authenticated session was exercised.
- **Responsiveness and accessibility.** The body fit at the measured widths. The root overflow is detailed below. The 390px stage was 3268px tall and the stale notification covered the masthead. Trend switches measured 24px high even at 390px. Retain the chart's arrow keys, Home/End and exact table. Increase targets and use an ink focus ring. Preserve source detail without hover.

## Proposed review

For the administrator deciding what to inspect next, pair a severity-ordered list with one selected explanation, one forward action and the time of the snapshot. Stack details directly after selection on narrow screens. Use paper, hairlines and tabular numbers, reserve lime for forward action. Keep the comparison and attendance context below. This is an experiment pending operator review.

## Review the prototype

From the dedicated Work OS checkout, run `npm --prefix desktop/work-os-companion run dev -- --port 5294 --host 127.0.0.1`. The opt-in flag is available only through the companion development preview.

| URL at http://127.0.0.1:5294 | What to try |
| --- | --- |
| `/?preview-admin&section=overview` | Compare the unchanged board. |
| `/?preview-admin&section=overview&triage` | Select an issue, filter its area, open a section, expand recent activity and inspect source times. |
| `/?preview-admin&section=overview&triage&issue=reports_pending_review&theme=dark` | Open the review queue and inspect a report. No approval is required or simulated. |
| `/?preview-admin&section=overview&triage&state=stale` | Keep the decision list during retry. The clock is synthetic and advances one minute on refresh. |
| `/?preview-admin&section=overview&triage&state=error` | Retry a cold failure. Substitute loading, empty or degraded to inspect the other states. Loading is held until masthead refresh. |

The existing section views and drawers use local samples. The queue opens a section, not an individual dispute or overdue-only filter. Outcomes opens Completed. The chart uses seven workdays while the Tasks header uses seven calendar days. The preview has no employee switch, session, live writes, or provider verification. The default preview and product keep their current behavior.

## Rendered evidence

- Chromium measured the first decision at 1,239px on desktop and 2,779px at 390px. The selected action is visible without scrolling at both widths in the prototype. At 390px the original body fit, but the root extended to 485px due to the exact-values table. The revised board contains the table and measures 390px. Desktop and compact widths also matched the root in light and dark.
- The queue accepted Home, End and arrows. Its area filter narrowed the available actions. Opened EOD Review, Ben's report, the task drawer, People, Evidence, Otto Recaps and notifications. No decisions or writes submitted. The trend responded to measure changes and keyboard navigation. Checked the recent event and source disclosures. Visible Overview controls measured at least 40px tall. Reduced motion showed zero active animations.
- Dense fixture showed eight people, two pending reports, 43 open tasks, five overdue and 26 completed across the seven workdays. Verified the 26 and 43 row destinations. A browser-only layout stress test injected 120 long names, 850 open tasks, 127 overdue tasks and 115 waiting reports. The root fit 390, 720 and 1440px. Those stress values check layout only. The drill-downs were exercised with the linked default samples.
- Retried loading, error, stale and degraded states. A 61-second browser clock advance exposed expired preview reads in Review and Evidence. Re-seeding on section navigation restored both without a connected session. TestSprite rejected its API key. No installed-app, authenticated or production acceptance is implied.
- CodeRabbit identified one minor keyboard issue. After tabbing to another row, arrows used the selected row as their origin. Changed the handler to follow focus. Chromium verified Tab to row three, Down to row four, Home, End, Up and Enter. The report date popover and report drawer returned focus on Escape. Chart hover and the equivalent keyboard readout both exposed exact values.
