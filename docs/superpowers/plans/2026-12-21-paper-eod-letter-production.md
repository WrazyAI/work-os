# Paper Trail EOD Letter Production Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the desktop companion's employee EOD experience with the approved Letter stationery design while preserving every production contract, workflow, and escape hatch.

**Architecture:** Keep `EodReviewView` as the employee route controller and App as the mutation/query owner. Add a read-only employee report-history endpoint, a focused Letter stationery/art module, a new `eod-letter.css` scoped under `.paper-eod`/`.eod-letter`, a rewritten `EodStructuredComposer` that renders all three editable sections on one sheet plus an in-place review document, an archive landing component, and a Letter employee reading view. Legacy markdown EOD keeps its production editor/logic and is restyled inside the Letter scope. Admin review keeps using `EodStructuredReadingView` unchanged.

**Tech Stack:** React 19, TypeScript, TanStack Query, CSS, Vite/Vitest, Next.js API routes, node:test.

**Spec:** User brief "Work OS Companion — Paper Trail EOD Production Implementation" plus `docs/design/areas/eod-review.md`, approved Letter prototype at `?preview-eod&paper=letter`, and visuals in `/home/zahemen/.codex/visualizations/2026/12/21/paper-eod/`.

## Global Constraints

- Do not merge, deploy, publish, or bump versions.
- Preserve real APIs, persistence, eligibility, validation, permissions, and provenance.
- Never hardcode prototype dates/people/content/counts.
- Scope all styles to EOD (`paper-eod` on the employee workspace) so admin/shared surfaces and other pages do not regress.
- Honor `prefers-reduced-motion`, text scaling (`--text-scale`), light/dark themes, and 360/390/768/981/1024/1250/1440 widths.
- Keep the prototype selector/theme toggle development-only outside production.
- Keep TestSprite unconfigured/not rotated.

## Tasks

### Task 1: Employee EOD history endpoint + contracts

**Files:**
- Modify: `src/lib/work-os-eod.ts`
- Create: `src/app/api/work-os/me/eod/reports/route.ts`
- Modify: `test/work-os-eod-outstanding.test.mts` or create `test/work-os-eod-history.test.mts`
- Modify: `desktop/work-os-companion/src/types.ts`, `queryClient.ts`, `workOsQueries.ts`

- [ ] Add pure `summarizeEmployeeEodHistoryRow` projection (id, date, status, title, summary, counts, submittedAt, reviewedAt, managerNotes, structured flag) and `listEmployeeEodReports(access, limit)`.
- [ ] Add employee-scoped route requiring `employee_companion` + person, clamping limit.
- [ ] Add companion `EodReportHistoryDay`/`EodReportsData` types, `workOsKeys.eodReports`, `useEodReportsQuery`.
- [ ] Test projection: structured summary/source, legacy markdown fallback, manager notes/review status, missing fields. Run node:test.

### Task 2: Letter stationery foundation and shared art

**Files:**
- Create: `desktop/work-os-companion/src/EodLetterArt.tsx` (stamp, postmark, mark-safe unique SVG ids)
- Create: `desktop/work-os-companion/src/styles/eod-letter.css`
- Modify: `desktop/work-os-companion/src/entries/appEntry.tsx` (import CSS)
- Modify: `desktop/work-os-companion/src/App.tsx` (`paper-eod` class for review view)

- [ ] Implement `.paper-eod` tokens/scoping, TrailInter usage, sheet, airmail stripe, stacked-paper depth, dark theme, focus ring, reduced motion.
- [ ] Implement crisp stamp art with unique IDs and decorative aria-hidden.
- [ ] Test/verify CSS scoping and text-scale-friendly px declarations.

### Task 3: Letter structured composer

**Files:**
- Rewrite: `desktop/work-os-companion/src/EodStructuredComposer.tsx`
- Modify: `desktop/work-os-companion/src/EodEvidenceDrawer.tsx`
- Modify: `desktop/work-os-companion/src/EodStructuredComposer.render.test.ts`, `EodStructuredComposer.submit.test.tsx`

- [ ] Add failing render tests for: three visible editable sections; numbered 01/02/03; suggestions collapsed and openable; status ticket counts; day record rows derived from evidence; Loom only when enabled; no fabricated recipient.
- [ ] Rewrite markup to Letter sheet: author/recipient/date header, stamp, numbered sections, auto-growing lines, Enter-to-add (Shift+Enter newline), remove/add, suggestion panel, status ticket, day record with per-source triggers, save state, rebuild/delete/all-EODs, shift notice, returned feedback.
- [ ] Implement in-place Review document: validates all 3 sections, focuses first missing and announces; summary auto-writes when missing/stale, streams, editable, regenerate with overwrite confirm; Loom attachment; Back to editing; single Submit CTA opens Letter confirmation dialog; stable idempotency key per confirmation; failure stays in dialog and retries; no optimistic submitted state.
- [ ] Preserve autosave debounce/flight/queued/conflict recovery/restore, lock during summary/submission, unmount abort.
- [ ] Restyle Evidence drawer via Letter triggers and scoped CSS; preserve arrow-key tabs, Escape/focus restore, record links, Loom validation/attach/remove, screenshots.
- [ ] Run focused vitest.

### Task 4: Letter employee reading view + submitted report + receipt

**Files:**
- Create: `desktop/work-os-companion/src/EodLetterReadingView.tsx`
- Modify: `desktop/work-os-companion/src/EodSubmittedReport.tsx`
- Modify: `desktop/work-os-companion/src/EodSubmitReceipt.tsx`
- Modify: tests `EodSubmittedReport.render.test.ts`, `EodStructuredReadingView.render.test.ts`, `EodSubmitReceipt.render.test.ts`

- [ ] Add failing tests for employee Letter reading: date/author/status, summary, sections, Loom, source-grouped evidence, manager notes/feedback, approved vs pending, legacy/plain-text/unavailable fallbacks, no edit controls.
- [ ] Implement Letter reading view only for employee variant; leave shared admin `EodStructuredReadingView` output/contract intact.
- [ ] Style submitted report/nav/outcome as finished Letter document with restrained sealed/status treatment; handle manager feedback and review timestamp.
- [ ] Add Letter receipt styling for delivered/queued; keep honest states and focus receipt heading.
- [ ] Run focused vitest.

### Task 5: Archive landing, returned report, legacy restyle, loading/error/waiting

**Files:**
- Create: `desktop/work-os-companion/src/EodLetterArchive.tsx`
- Create: `desktop/work-os-companion/src/EodDateJump.tsx` (clean calendar popover with keyboard/month nav, max today, min 2020-01-01, viewport placement; self-contained scoped CSS)
- Modify: `desktop/work-os-companion/src/app/views/EodReviewView.tsx`
- Modify: `desktop/work-os-companion/src/taskSurfaces.tsx` (only EOD composer/loading/shift notice styling hooks/markup as needed, preserve task surfaces)
- Modify: `desktop/work-os-companion/src/App.tsx` (query wiring/invalidation, handlers, authorName)
- Modify: `EodPreview.tsx`, `EodOutstandingPreview.tsx` dev fixtures to drive production states
- Tests: `EodSubmittedReport.render.test.ts`, new composer/archive render tests

- [ ] Add failing tests for archive: reports sorted, status labels, draft/submitted/approved/changes requested, outstanding, choose date, empty/loading/error/retry states.
- [ ] Implement archive landing on Letter sheet with restrained correspondence list, status tickets, today entry, date jump, outstanding list, shift-open/create-draft/status actions.
- [ ] Wire EodReviewView: history query props, select report/date -> today/historical, returned report feedback banner to composer, submitted/approved reader, legacy editor, loading/error/gate/waiting states in Letter shape.
- [ ] Style legacy EodComposer in Letter scope while preserving Preview/Raw, annotations, refine, Loom analyze, screenshots, redraft/delete/submit.
- [ ] Add clean date picker (`EodDateJump`) and verify keyboard navigation, disabled future dates, months, focus, viewport placement.
- [ ] Run focused vitest.

### Task 6: Preview fixtures, gallery, browser verification

**Files:**
- Modify: `EodPreview.tsx` with `?preview-eod=<state>` states including production, blank, fresh, returned, archive, loading, error, gate, review-confirm, summary-error, legacy, submitted, approved, legacy-submitted, outstanding, waiting.
- Create gallery in `docs/verification/paper-eod/` (static HTML + representative PNGs) linked from a `?preview-eod-gallery` dev entry or local docs server; capture with Playwright/browser.
- Run browser journeys at 1440/1250/1024/981/768/390/360, dark/light, keyboard, reduced motion. Inspect console errors/requests/overflow/layout stability.
- Fix valid issues and rerun.

### Task 7: Documentation, tests, review, PR

**Files:**
- Update `docs/design/areas/eod-review.md` (Letter companion treatment and archive/history endpoint).
- Update `desktop/work-os-companion/CHANGELOG.md` and `desktop/work-os-companion/release-queue.json` per policy without version bump/release.
- Update PR #350 body with verification evidence/limitations.

- [ ] Run companion tsc, full vitest, root `npm run work-os:typecheck`, relevant node tests, full `npm run work-os:test`, `npm run build` (companion/web as relevant), asset/packaging checks.
- [ ] Run CodeRabbit review, fix valid findings, rerun affected checks.
- [ ] Check TestSprite auth status without setup/rotation; report honestly.
- [ ] Commit/push branch, verify draft PR CI, complete ledger task, leave worktree clean + preview server running.

## Review Focus

- Long report / dense evidence at 981px: sidebar never crushes sheet; no horizontal overflow; controls reachable.
- Summary racing edits/reload/unmount/queued save: no overwritten words, no stale submit, no duplicate submit.
- Returned/rejected report: feedback visible, edit/resubmit works, nothing falsely marked submitted/approved before server confirmation.
- Legacy/plain-text/missing report fields: readable, no invented content, raw/full record still available.
- Date jump + evidence dialog: keyboard/Escape/focus restoration, disabled future dates, mobile sheet placement; evidence counts match source groups.
