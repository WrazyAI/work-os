# Companion Overview design review

Baseline 7c7f18a4, Windows Nightly 0.5.69 source. Chromium, 1440 × 940, 1024 × 940 and 390 × 844, both themes. Synthetic data only.

## Findings by operator impact

- **Data and clarity.** A standing warning reported a ten-hour-old snapshot while the headline said “just now”. The timestamp compares generatedAt to itself. The preview fixes generation at 09:42 UTC. Today's final series point had 4 outcomes versus 6 in the summary, and 5 recaps versus 24. These discrepancies concern the fixture. The age calculation also runs on the connected path. A refresh error replaces cached content in OverviewPage. Never interpret an unavailable source as a clear queue.
- **Hierarchy and density.** The headline identifies a disputed record but offers no action. At desktop height, the entire first screen ends inside Observed time, before the actionable queue. On narrow screens the four stacked measures push even the trend below the fold. Keep one board and the employee Insights typography and disclosure rhythm. Give the operator a short path from the issue to its owning workspace.
- **Interactions.** The dispute opens Evidence at section level. Outcomes opens Tasks, with open tasks selected. The links promise more precision than their targets. The person row opened Amara's drawer. The workspace menu, bell and Otto Recaps restored focus on Escape. Leaving a section via a row removed its trigger. The preview employee switch is a no-op. In App.tsx the masthead and profile switch require the session admin role and pass the profile leave guard. The reverse switch requires a mapped workday. The overview API independently calls requireWorkOsAdmin with organization and authorization headers. No authenticated session was exercised.
- **Responsiveness and accessibility.** No horizontal document overflow at the measured widths. The 390px stage was 3268px tall and the stale notification covered the masthead. Trend switches measured 24px high even at 390px. Retain the chart's arrow keys, Home/End and exact table. Increase targets and use an ink focus ring. Preserve source detail without hover.

## Proposed review

For the administrator deciding what to inspect next, pair a severity-ordered list with one selected explanation, one forward action and the time of the snapshot. Stack details directly after selection on narrow screens. Use paper, hairlines and tabular numbers, reserve lime for forward action. Keep the comparison and attendance context below. This is an experiment pending operator review.
