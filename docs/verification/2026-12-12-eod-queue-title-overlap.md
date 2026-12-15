# EOD Review queue title overlap — 2026-12-12

## Symptom

At compact desktop widths, the EOD Review queue's person subtitle (the report
title) painted across the Report column. In the reported screenshot the row
read `EOD Report: David Z — December 11, 2026` under the person name while the
same line crossed `Restyle town page template` in the next column.

## Root cause

The queue is five fixed tracks below 1200px (`table-layout: fixed`). At a
1002px viewport the first cell was 183.3px wide with 155.3px of content width.
The person cell's `.admin-person` is an inline-flex whose shrink-to-fit width
stayed at its max-content width (238px) because the nowrap subtitle did not
shrink. The cell has no clipping, so the extra 70.7px painted over the Report
column, which began at x=262.3.

`min-width: 0` alone on the identity wrapper did not help; the inline-flex
container still used its intrinsic min-content width. Capping the container to
the cell and making the wrapper explicitly shrinkable fixed it:

```css
.admin-person { max-width: 100%; }
.admin-person > span:not(.admin-avatar) { min-width: 0; }
```

## Rendered evidence

Real `?preview-admin&section=review` fixture through Vite, with the production
long title substituted into the first row:

| Viewport | Result |
| --- | --- |
| 1440 light | Report title fits fully (223px); person ends at 454.1, Report starts at 503.1. No collision. |
| 1024 light | Identity capped at 155.3px; subtitle scroll width 223px, client 117px, ellipsized. Person ends at 299, Report starts at 313. No collision. |
| 1024 dark | Same geometry in dark theme; subtitle ellipsized, Report column clear. |
| 390 light | Stacked queue; subtitle truncates within the card, no page horizontal overflow (`scrollWidth` 375 at a 390px viewport). |

Fixed five-track layout before the change (static repro with the exact queue
markup and CSS): cell 183.3px, person 238px, subtitle right edge 331px versus
Report left edge 262.3px.

## Verification commands

- `npx vitest run src/adminReviewControls.render.test.ts` — 15/15 passed.
- `npm run build` (companion `tsc --noEmit` + Vite production build) — passed.
- `npm run work-os:typecheck` — passed.
- Full `npm run work-os:test` — 1,784 passed / 0 failed / 16 opt-in skipped,
  exit 0.
- CodeRabbit 0.9.9 against `62a5ad87`: one major finding asked whether 0.5.66
  was published before bumping to 0.5.67. `npm run companion:release:status`
  confirmed 0.5.66 is the latest published Stable and Nightly, so the finding
  was not applicable; no code finding.
