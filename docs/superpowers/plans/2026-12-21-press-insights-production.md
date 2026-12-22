# Press Insights Production Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make the approved Press paper-trail design the real employee Insights experience in the Work OS desktop companion while preserving every existing metric, capability, data contract, source link, and correction path.

**Architecture:** Keep the server `InsightsData` contract unchanged. Add pure presentation/model helpers in `insights.ts`, a Press presentation layer (`InsightsView.tsx`, `InsightPressCharts.tsx`, `InsightPressDialogs.tsx`, `insight-press.css`) that consumes real `InsightsData`, and reuse the existing supporting chart primitives and source components. Extend the preview fixture and App wiring only for real `through` period navigation, retry, and dev previews. Delete the prototype-only selector files.

**Tech Stack:** React 19, TypeScript, Vite 7, Vitest 5, happy-dom, existing TanStack Query/API wiring, CSS tokens, lucide-react icons, native SVG/CSS artwork.

**Spec:** User-approved Press brief (2026-12-21) plus `docs/design/areas/insights.md`, `docs/design/foundations.md`, `docs/design/tokens.md`, and the approved prototype at commit `3d5d4d3b`.

## Global Constraints

- Do not modify backend metric definitions or invent synthetic production data.
- Do not change admin Insights or unrelated Tasks/EOD surfaces.
- Preserve Today/day, 7d, and 30d ranges; add period navigation only through the existing `through` query parameter.
- Keep main range total stable while selecting days.
- Daily plan progress responds to the selected day; missing plans say "No plan recorded", never 0%.
- "Completed outside the plan" is derived only when production data supports it (the server's `completedOutsidePlan` on a recorded plan; plan counts come from `planAdherence`).
- All Insights dialogs use fixed headers, inset symmetrical scrollbars, focus trap, Escape close, focus restoration, and scroll lock.
- Respect `prefers-reduced-motion`, `--text-scale`, light/dark themes, 360px–1440px widths, and keyboard/touch access.
- No prototype design selector in production; no Orbit/Studio in production.
- Keep fonts/assets packaged; keep the Vite dev fs allowance for the bundled `TrailInter` font.
- Do not merge, deploy, publish, or bump app versions.

## Review Focus

- A day with a recorded plan whose denominator is zero must not show 0% or imply failure.
- A day with no plan must not be treated as 0% completion; completed tasks remain visible.
- Previous period missing or zero must not create misleading percentage/delta copy.
- Daily breakdown rows must open the exact visible date after reverse ordering (first, middle, last, and all selectable days).
- Dialog scrollbars must stay inset/symmetrical with no header shift at narrow widths and no focus loss on close.
- Keyboard chart navigation (arrows/Home/End), roving tabindex, exact accessible values, and reduced motion must work without replaying entrance animations on day selection.
- Source records keep employee/date scope: task/plan links navigate, check-ins/evidence stay inline, corrections keep their original session/date, provider status is never inferred from missing data.

---

### Task 1: Pure Insights presentation helpers and regression tests

**Files:**
- Modify: `desktop/work-os-companion/src/insights.ts`
- Test: `desktop/work-os-companion/src/insights.test.ts`

**Interfaces:**
- Produces:
  - `type InsightMetricKey = "tasks" | "session" | "checkins"`
  - `INSIGHT_METRICS: Array<{ key: InsightMetricKey; label: string }>`
  - `insightRangeLength(range): number`
  - `insightPeriodLabel(range): string`
  - `shiftInsightPeriod(range, through, direction, maxDate?): string | null`
  - `formatInsightPeriod(from, through): string`
  - `insightMetricValue(row: Pick<InsightDay, ...>, metric): number`
  - `formatInsightMetricValue(value, metric): string`
  - `formatInsightMetricDelta(delta, metric): string`
  - `dailyPlanProgress(day: InsightDay): { state: "none" | "empty" | "recorded"; planStatus: InsightDay["planStatus"]; planned: number; completed: number; percent: number | null; outsidePlan: number | null }`
  - `planStatusLabel(status): string`
  - `comparablePeriod(data: InsightsData): InsightComparison | null`
  - `insightComparisonRows(data: InsightsData): InsightComparisonRow[]`
  - `insightAppTime(days: InsightDay[]): { trackedMinutes: number; apps: Array<{ name: string; minutes: number }>; daysTracked: number }`

- [x] Write failing tests for range navigation, plan progress states (full, partial, zero numerator, zero denominator, missing plan, outside-plan work), metric formatting, comparison availability/zero handling, and app-time aggregation.
- [x] Run focused Vitest and confirm RED.
- [x] Implement helpers minimally; keep existing exports and behavior.
- [x] Run focused Vitest and confirm GREEN.
- [x] Commit checkpoint.

### Task 2: Press overview composition

**Files:**
- Create: `desktop/work-os-companion/src/InsightPressCharts.tsx`
- Create: `desktop/work-os-companion/src/InsightDatePicker.tsx`
- Create: `desktop/work-os-companion/src/InsightDialog.tsx`
- Create: `desktop/work-os-companion/src/insight-press.css`
- Rewrite: `desktop/work-os-companion/src/InsightsView.tsx`

**Interfaces:**
- `PersonalInsights` keeps existing props and adds optional `through`, `currentDate`, `onThrough`, `onRetry`, `refreshing`, `synthesizeRequest`, `initialDate`, `initialMetric`, `initialDialog`.
- Consumes Task 1 helpers and existing `InsightCharts`/`InsightRecords`/`InsightSynthesis` components.
- Produces Press ticket (metric switcher, range total + comparison, diagonal day chart with solid selected bar, selected-day summary, prev/next, View day), plan progress panel (guilloche seal with stable memoized engraving, ring, exact copy, no-plan states, barcode), period navigation + date picker + range switch, supporting navigation cards, supporting disclosures (plan reliability, work rhythm, record mix/check-in types, closing attention, evidence/sources), next focus, synthesis, loading/empty/stale/error states.

- [x] Write render/interaction tests for stable total during day selection, metric switching, plan panel following selected date, keyboard Home/End/arrows, missing plan copy, comparison missing/zero copy, source links, and single-day no-trend composition.
- [x] Run tests and confirm RED.
- [x] Implement components and scoped CSS (light/dark, 1440–360 responsive, reduced motion, text scale).
- [x] Run focused tests and typecheck; confirm GREEN.
- [x] Commit checkpoint.

### Task 3: Press dialogs and daily records

**Files:**
- Create: `desktop/work-os-companion/src/InsightPressDialogs.tsx`
- Modify: `desktop/work-os-companion/src/InsightRecords.tsx`
- Test: `desktop/work-os-companion/src/InsightPressDialogs.interaction.test.tsx`

**Interfaces:**
- `InsightDialog` (fixed header, inset scroll region, focus trap, Escape/backdrop close, focus restore, scroll lock).
- `DailyBreakdownDialog` (newest-first exact date mapping; opens Day record for matching date; period plan summary).
- `DayRecordDialog` (fixed header, prev/next date within range, focus, plan status/adherence, completed-outside-plan, check-ins, session/break/correction, app time, linked records inline/navigation).
- `ComparePeriodsDialog` (current vs previous exact values, raw totals distinct from percentages, missing/zero states).
- `AppTimeDialog` (period total, per-app shares, daily breakdown, Worktivity status/freshness, separate from session time).

- [x] Write failing interaction tests for date-index mapping across first/middle/last and all 7d/30d days, plan states, scrollable region semantics, Escape/focus restore, correction callback scope, comparison rows, and app-time data.
- [x] Run tests and confirm RED.
- [x] Implement dialogs and CSS; keep `RecordLinks`/`EvidenceSources` inline/navigation contracts.
- [x] Run tests and confirm GREEN.
- [x] Commit checkpoint.

### Task 4: Production wiring, previews, and prototype removal

**Files:**
- Modify: `desktop/work-os-companion/src/App.tsx`
- Modify: `desktop/work-os-companion/src/scenarios.ts`
- Rewrite: `desktop/work-os-companion/src/InsightsPreview.tsx`
- Delete: `desktop/work-os-companion/src/InsightStudies.tsx`, `InsightPrints.tsx`, `insightPrintData.ts`, `styles/insight-studies.css`, `OutcomeReview.tsx` (after moving `comparablePeriod`), `OutcomeReview.interaction.test.tsx`
- Keep/comment: `desktop/work-os-companion/vite.config.ts` font allowance

**Interfaces:**
- App adds `press-insights` workspace class for `view === "insights"`, optional `insightThrough` state, passes `through`, `currentDate`, `onThrough`, `onRetry`, `refreshing` to `PersonalInsights`.
- `insightsFixture(day, range, through?)` supports offline period navigation while preserving default behavior.
- Dev preview supports ranges, states, dialogs, day/plan states, theme, text scale, and a gallery of links; no production selector.

- [x] Add/extend tests for `insightsFixture` through anchoring and App wiring/static contracts.
- [x] Implement wiring, preview fixture/gallery, delete prototype files, update outdated static tests.
- [x] Run focused tests/typecheck and confirm GREEN.
- [x] Commit checkpoint.

### Task 5: Documentation, gallery, full verification, review, and PR

**Files:**
- Modify: `docs/design/areas/insights.md` (Press contract + capability/metric inventory summary)
- Modify: `desktop/work-os-companion/CHANGELOG.md` (`## Unreleased` employee bullet)
- Modify: `desktop/work-os-companion/release-queue.json` (append one outcome record)
- Create: local visual comparison gallery (dev preview entry + captured screenshots under `docs/design/` or approved visualizations folder) and plan/verification notes.

- [x] Update docs/changelog/release queue per policy (no version bump).
- [x] Run companion typecheck, focused Insights tests, full companion Vitest, root `work-os:typecheck`, `work-os:test`, companion production build, packaging/asset checks.
- [x] Browser-verify journeys 1–8 at required widths/themes/keyboard/reduced motion; capture before/after gallery; fix issues and rerun.
- [x] Run CodeRabbit, evaluate/fix valid findings, rerun affected checks.
- [x] Check TestSprite auth; report limitation without setup/rotation if unavailable.
- [x] Push branch, update draft PR #351 with evidence/limitations, resolve CI failures introduced.
- [x] Complete ledger task `a774bdde-0aa2-4bba-96c6-28d89f15e73e`; leave worktree clean and preview server running.
