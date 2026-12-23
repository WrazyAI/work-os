# Paper Trail — the employee EOD page

Date: 2026-12-21
Ledger: `363be785-8896-49e8-bbaa-11f231437699`
Branch: `codex/paper-eod` · Draft PR: <https://github.com/WrazyAI/work-os/pull/350>

## Outcome

The actual employee EOD page is now a calm Paper Trail desk in the desktop
companion: the guided one-question-at-a-time flow from the `before.png`
reference, rebuilt with the app's current stationery, type, colour and
restraint. Production renders `EodStructuredComposer`; the earlier Letter
study remains available only in development fixtures at
`?preview-eod=letter`. Original reference images were never modified.

## What changed

- **Studio-clean guided composer.** One warm-paper sheet beside a quiet rail.
  The question is the heading; prompts, step counters, subtitles and eyebrows
  are gone. Numbered steps become lime checks, progress is three compact bars
  with `n of 3`, and the primary action is a lime pill matching My Day/Paper
  Trail. Lines read like ruled entries with editable auto-growing text,
  Enter/Shift+Enter, add/remove focus handling and a compact
  `Draft saved` footer.
- **Full production behavior preserved.** Suggestions (source-labelled,
  consumed state), optional Loom validation/attach/remove, read-only evidence
  drawer with tabs, record links, screenshots and lightbox, autosave
  queue/conflict recovery with Reload report and Restore my text, Rebuild from
  record, delete draft, All EODs, returned-report manager feedback, and
  clocked-out/shift-open notices all stay.
- **Finished review in the same sheet.** Summary streaming can be cancelled;
  the employee can edit their own summary (`Written by you`), regenerate with
  a confirmation before replacing an edit, retry failures, or correct a stale
  summary manually. Review readback uses numbered sections. `Submit for review`
  opens a concise `Send this report?` confirmation with a stable idempotency
  key; failure keeps the dialog open and retries the same key; queued
  submissions keep their honest receipt.
- **Quieter shared surfaces.** Removed the unnecessary eyebrow labels from
  submitted/approved reading, archive, receipt and legacy draft; the masthead
  date now sits inline with the title. Scoped Paper Trail styles stay under
  `.paper-eod`; admin EOD review is unchanged.
- **Dev preview states.** `?preview-eod=structured` is the production desk;
  it adds `blank`, `returned`, `theme=dark`, `shift-open`, `summary-error`,
  `save-conflict`, `submit-error`, `guide=suggestions|evidence|loom|review|confirm|save-error`
  for reproducible visual verification. `?preview-eod=letter` keeps the
  earlier Letter study.

## Verification

- Companion TypeScript (`npx tsc --noEmit`): passed.
- Companion production build (`npm run build`): passed (existing chunk-size
  warning only).
- Companion full Vitest: **305 files / 2,521 tests passed** (final run after all fixes).
- Focused EOD Vitest: 17 files / 119 tests passed after the final review fix
  (composer render/submit, reading, archive, receipt, legacy, structured/desktop
  contract guards).
- Root `npm run work-os:typecheck`: passed.
- Root full `npm run work-os:test`: **1,876 tests / 1,860 passed / 16 opt-in
  PostgreSQL skipped / 0 failed** (585 s). Two follow-up contract tests added
  after that run (manual-summary save/submit metadata and server guard) passed
  in the focused root EOD run: **22/22**, bringing the suite to 1,878 tests.
- Browser verification with Chromium against production components through the
  dev fixture (port 5311):
  - **14/14** guided interaction checks passed: concise copy and rail
    navigation, saving→saved, add/Enter/Shift+Enter/remove focus, blank
    validation, suggestions, evidence tabs/keyboard/Escape/focus restore, Loom
    validation/remove/attach, streamed summary/edit authorship/regenerate
    confirmation, confirmation cancel/focus + send, submit failure retry,
    summary error retry, save conflict reload/restore, returned feedback, and
    stale-entry summary refresh.
  - **80/80** viewport/theme/text-scale/reduced-motion checks passed with no
    page errors, no horizontal overflow and no dialog clipping across 1440,
    1250, 1024, 981, 768, 390 and 360 px; light/dark; draft/blank/suggestions/
    review/confirm/returned/evidence; 125% text scale at 981 and 390; reduced
    motion at 1440 and 390.
  - **390px touch flow** (add line, suggestions, review, confirmation, send)
    completed with 0 page errors; the composer's own controls meet the 40px
    target (the only smaller controls are the existing shell chrome).
- Visual comparison gallery: [`docs/verification/paper-eod/index.html`](paper-eod/index.html)
  — original `before.png` reference, approved Letter study, and fresh
  production captures (57 images total: 54 production captures plus 3 read-only reference images).
- CodeRabbit review against `6300c607`: 2 findings, both resolved. Existing-line
  Enter focus no longer leaves a deferred focus target; a manual summary with
  `summarySource: null` and `summaryGeneratedAt: null` was verified accepted by
  `mergeEodComposition`, `eodSummaryIsCurrent`, `applyStructuredBrief` and both
  server handlers (`saveWorkOsEodComposition` / `submitWorkOsEod`), with focused
  tests.
- Documentation updated: `docs/design/areas/eod-review.md`.
- Companion release bookkeeping: appended one release-queue outcome
  (`paper-trail-eod-desk`) and updated the single Unreleased changelog line;
  no version bump, tag, publish or release.

## Preview entry points

- Production EOD desk: <http://127.0.0.1:5311/?preview-eod=structured>
- Blank desk: <http://127.0.0.1:5311/?preview-eod=structured&blank>
- Review: <http://127.0.0.1:5311/?preview-eod=structured&guide=review>
- Confirmation: <http://127.0.0.1:5311/?preview-eod=structured&guide=confirm>
- Dark: <http://127.0.0.1:5311/?preview-eod=structured&theme=dark>
- Earlier Letter study (dev only): <http://127.0.0.1:5311/?preview-eod=letter>
- Archive: <http://127.0.0.1:5311/?preview-eod=archive>
- Gallery (served locally): <http://127.0.0.1:5315/>

## Limitations / not done by design

- Browser checks use fixture-backed captures of production components; no live
  authenticated employee account was modified and no database migration was
  required.
- Root `npm run build` remains blocked in this worktree environment by the
  symlinked package tree (`Could not find the Next.js package`) and the
  webpack fallback's pre-existing missing `@anomaly/tear` type modules in
  `test/tear`; companion production build and both typechecks passed.
- TestSprite remains unavailable because the configured API key is invalid or
  revoked; no setup or credential rotation was attempted.
- No merge, deployment, release publication or app version bump was done.

## Follow-up fixes after independent review

- Autosave no longer replaces on-screen text with the cleaned saved copy, so
  new blank lines, trailing spaces and focus survive. The composer's earlier
  tests missed this because their save did not hand the stored report back;
  the preview and `EodStructuredComposer.autosave.test.tsx` now do.
- Conflict recovery stays available until restored or dismissed, and reports
  success only after the saved report has loaded. The sheet is read-only while
  it loads, so typing early cannot save the older copy over the newer one.
- The summary can be written by hand after Otto fails or is cancelled, and an
  own summary can be kept when entries change.
- Full record rows keep a readable title at 360px (215px, previously crushed),
  repeated report sections show every line, and feedback from before a
  resubmission is labelled as earlier.
- Desk, review, submitted, approved and legacy captures were retaken.

## Polish pass

- The report states its date once, and Full recorded day no longer repeats the
  whole report. One-off work across many projects reads as one list.
- A summary with no recorded source is credited to its author, not to Otto.
- The archive reloads when opened after an autosave
  (`eodReportsFreshness.test.ts`); saving alone does not refetch it.
- Capitalised 9–11px labels are now sentence case at 11px or larger. Every
  control measured in the desk, archive, submitted, approved and legacy views is
  at least 40px high and text meets 4.5:1 contrast in light and dark, and a disabled `Refine draft` is readable.
- At 390px the title and header buttons share a row, so the sheet starts at
  176px and the report at 409px (previously 198px and 468px).
- Unused rules were removed from `eod-letter.css`, and rules used only by the
  development Letter study moved to `eod-letter-study.css`. Computed styles
  matched before and after the split in all 36 screen, width and theme
  combinations checked.
- Companion Vitest: 2,540 of 2,541 passed; the other, an admin task-list test
  this branch does not touch, timed out at 5 s on a busy machine and passed
  alone. Root EOD tests 130/130, both typechecks and the companion build passed.
- Captures were retaken wherever the screen changed.
