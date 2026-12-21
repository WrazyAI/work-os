> **Superseded for production:** The employee EOD page now ships the refined guided Paper Trail desk in `EodStructuredComposer`; the Letter work below remains a development-only study at `?preview-eod=letter`. See [`2026-12-21-paper-eod-page.md`](2026-12-21-paper-eod-page.md).

# Paper Trail EOD — Letter production implementation

Date: 2026-12-21
Ledger: `3feb54e4-af9a-4a6c-8cef-57b932bf18fa`
Branch: `codex/paper-eod` · Draft PR: <https://github.com/WrazyAI/work-os/pull/350>

## Outcome

The desktop companion's employee EOD experience now uses the approved Letter
stationery across the report composer, final review, submission confirmation,
receipt and historical reading, correspondence archive, returned-report
revision, outstanding/eligibility states, evidence drawer, screenshot viewer,
Loom management and the legacy markdown workflow. The original guided
structured view remains untouched as the visual `before` reference in
`?preview-eod=structured`, as requested by the operator.

All data, persistence, APIs, eligibility rules, summary streaming/fallback,
autosave/queue/conflict recovery, permissions, read-only evidence, and
submission semantics are unchanged. The new archive uses a self-scoped,
paged `GET /api/work-os/me/eod/reports` projection over the employee's own
`work_reports`.

## Capability matrix

| Area | Production behavior | Where | Verification |
|---|---|---|---|
| A. Availability / preparation | Server-owned schedule, shift gate, silent prepare, recovery and waiting stay intact; archive shows today's ticket, earlier outstanding days, date jump and shift prompt; loading/empty/error states are styled in Letter | `EodReviewView`, `EodLetterArchive`, `EodDateJump`, unchanged `App` prepare/redraft flow | Focused render/interaction tests, browser preview states `gate`, `loading`, `waiting`, `shift-open`, `archive-waiting`, `archive-empty/loading/error` |
| B. Structured composition | One Letter sheet with numbered Completed / In progress / Next, auto-growing editable lines, Enter/Shift+Enter, add/remove with focus restoration, suggestions, draft restoration and bounds | `EodLetterComposer` | 22 composer interaction tests + browser blank/filled/add/remove/suggestion/autosize journeys |
| C. Suggestions | Per-section source-labelled panel from server suggestions; consumed/empty states; accepted line becomes ordinary editable text; no fabricated lines | `EodLetterComposer` | Render tests + browser suggestions acceptance |
| D. Summary | Required-section validation, streamed Otto summary with assembled fallback, cancel, edit (employee authorship), regenerate, overwrite confirmation for edited/stale text, retry, stale detection, signature sync | `EodLetterComposer`, unchanged `eodStructuredApi` and summary route | Unit tests for streaming/cancel/edit/stale/manual correction/failure/retry/queued; browser cancel, edit, stale confirm and retry journeys |
| E. Day record / evidence | Rows derived from evidence groups with exact record counts, honest labels, source tabs, record links, screenshots/lightbox, read-only snapshot | `EodLetterComposer`, `EodEvidenceDrawer`, `ScreenshotGallery` | `eodDayRecordRows` tests, drawer/keyboard tests, browser Tasks/Worktivity/lightbox journeys |
| F. Loom | Optional link validation, attach/remove, persistence, feature flag, read-only submission display; legacy Loom analysis retained | `EodLetterComposer`, `EodLetterReadingView`, legacy `EodComposer` | Unit + browser invalid/valid/remove; submitted report Loom presentation |
| G. Submission / confirmation | Finished review in the same sheet, explicit confirmation dialog, cancel/return, locked progress, failure retains dialog and retries with the same idempotency key, no optimistic sent state, queued receipt honest | `EodLetterComposer`, `EodReviewView`, `EodSubmitReceipt` | Submit tests (success, cancel, failure retry, duplicate suppression, queued) + browser confirmation/failure/retry/receipt |
| H. Submitted / history | Filed Letter reading with summary, work update, Loom, collapsed source evidence, full recorded day; archive with statuses, manager notes, returned-feedback action and paged history; approved/pending/returned distinctions | `EodLetterReadingView`, `EodSubmittedReport`, `EodLetterArchive`, history route | Reading/feedback/archive tests, server history projection tests, browser archive/reader/date-picker journeys |
| I. Legacy / exceptional | Markdown preview/raw, annotations, refine, Loom analysis, screenshot context, full record/report text; sparse/legacy reader fallback; large/long content; delete confirmation inherits Letter material | `EodComposer` (restyled inside `.paper-eod`), `EodReportDocument`, `TaskRemovalConfirmation` draft surface | Existing legacy tests plus browser legacy raw/preview/Loom and responsive captures |

## Intentional design and architecture decisions

- **Letter is presentation, not a new data model.** `EodLetterComposer` uses
  the same `EodStructuredReport`, `EodCompositionInput`, signature and API
  helpers as the web composer. The original `EodStructuredComposer` is
  preserved only for the untouched `?preview-eod=structured` before reference.
- **In-place finished review.** Review uses the same sheet with a read-only
  numbered document, editable summary, and a single confirmation dialog. A
  sticky desktop status ticket stays reachable on long reports without covering
  fields; the footer flows below the document.
- **Employee edits are their own.** Editing a summary sets its source to
  `null` (`Written by you`) and updates the composition signature; changing
  report lines after generation makes it stale. An edited stale summary is kept
  visible and requires explicit replacement confirmation before Otto rewrites
  it.
- **Evidence is the day record.** Every displayed row is derived from the real
  evidence snapshot with exact counts. Provider marks remain in the drawer;
  the sidebar uses restrained monochrome line icons.
- **Scoped styling.** All Letter rules live in `styles/eod-letter.css` under
  `.paper-eod` (set only for the employee EOD view) or `.eod-letter`
  components. Admin EOD review continues to use `EodStructuredReadingView`.
- **History endpoint.** `listEmployeeEodReports` filters by organization,
  person and `kind = "eod"`, projects compact summaries, clamps limit/offset,
  and is consumed through an infinite query.

## Verification

Commands run from the `paper-eod` worktree unless noted:

- Companion TypeScript: `cd desktop/work-os-companion && npx tsc --noEmit` — passed.
- Companion production build: `cd desktop/work-os-companion && npm run build` — passed.
- Full companion Vitest: `cd desktop/work-os-companion && npx vitest run` —
  305 files, **2,514 passed**, 0 failed. (A single unrelated admin pagination
  timeout was observed under concurrent load and passed alone in 2.4 s before
  the final clean run.)
- Root Work OS typecheck: `npm run work-os:typecheck` — passed.
- Full Work OS suite: `npm run work-os:test` — **1,876 tests, 1,860 passed,
  16 opt-in PostgreSQL skipped, 0 failed**.
- Focused root EOD/desktop contracts: 99 passed across the EOD composer,
  structured, outstanding, history, shift-gate, report, facts, phrasing,
  summary-stream and desktop-static suites.
- Browser verification on production components through the dev preview
  fixture (Chromium, port 5311):
  - **47/47** interaction checks passed: validation/focus, suggestions,
    Enter/Shift+Enter, autosave label, summary streaming/edit/cancel/stale
    confirmation/manual correction/retry, evidence drawer/Escape focus,
    Tasks/Worktivity tabs, screenshot lightbox, Loom invalid/valid/remove,
    submission cancel/failure/retry/success, archive returned/draft/approved
    navigation, date-picker keyboard selection, earlier-days navigation and
    legacy preview/raw/Loom paths.
  - **140/140** viewport/theme/preference checks passed with no horizontal
    overflow and no page errors across 1440, 1250, 1024, 981, 768, 390 and
    360 px; light/dark; archive/submitted/returned/legacy/loading/waiting/gate/
    empty/error/queued/shift-open states; 125% text scale at 981 and 390; and
    reduced motion.
- Visual comparison gallery: [`docs/verification/paper-eod/index.html`](paper-eod/index.html)
  with 57 images (before, approved prototype, and production states).
- CodeRabbit review against `a3e07f70`:
  - Pass 1: 18 findings, all valid fixes applied or investigated (late draft
    save is refused by the server's `draft/rejected` status guard; report
    changes remount the composer by report id).
  - Pass 2 after fixes: 3 findings, all fixed (retry confirmation routing,
    manual stale-summary correction signature update, action-led changelog
    copy).
- TestSprite authentication check: `testsprite auth status` reports
  `API key is invalid or revoked` (key belongs to organization
  `b749ca60-b769-5a40-8264-9a8f76ea7eda`). Per instructions, no setup or
  credential rotation was performed; browser and automated verification were
  used instead.

## Preview entry points

- Production component preview: <http://127.0.0.1:5311/?preview-eod=letter>
- Archive: <http://127.0.0.1:5311/?preview-eod=archive>
- Dark: <http://127.0.0.1:5311/?preview-eod=letter&theme=dark>
- Original EOD (untouched before reference):
  <http://127.0.0.1:5311/?preview-eod=structured>
- Additional states: `blank`, `returned`, `submitted`, `approved`,
  `legacy`, `submitted-legacy`, `archive-empty`, `archive-loading`,
  `archive-error`, `archive-waiting`, `loading`, `waiting`, `gate`,
  `shift-open`, `queued`, `save-conflict`, `submit-error`, `summary-error`.
  Guides: `guide=review`, `guide=confirm`, `guide=evidence`, `guide=loom`,
  `guide=suggestions`, `guide=delete`, `guide=submit-error`, `guide=save-error`.
- Local gallery: open `docs/verification/paper-eod/index.html` (or serve
  that directory locally).

## Limitations / not done by design

- No merge, deploy, release publication, or version bump. Companion release
  queue now has 3 pending outcomes (threshold 5, not eligible); no app version
  metadata changed.
- No live authenticated employee-account EOD was submitted or mutated during
  verification; browser journeys use the dev fixture wrapping the production
  components, and server/API behavior is covered by root tests. No database
  migration was required or applied.
- The root Next.js `npm run build` could not complete in this worktree
  environment because Next/Turbopack could not resolve the symlinked package
  tree (`Could not find the Next.js package`) and the webpack fallback hit
  pre-existing missing `@anomaly/tear` type modules in `test/tear`. The
  companion production build and root `work-os:typecheck` passed.
- TestSprite remains unavailable due the revoked key above.
- Original `before.png` and the reference captures in the visualizations folder
  were never modified; gallery copies are read-only duplicates.
