# Recap status filter and composer spacing

## Context

Employees review recaps across the web Recent activity panel, the floating
companion's Recaps tab, and the main companion's Recaps panel. None of them can
show only recaps still awaiting review, so finding one means scanning the whole
stream. Administrators have the same gap in Evidence → Activity recaps.

Approved behavior:

- Unfinished = the recap is ready and still `inferred`.
- Finished = confirmed or amended by any source, including payroll auto.
- Filter defaults off. State is local to the open surface, never persisted.
- Employee filter copy: "Showing only unapproved recaps" / "Showing all recaps".
- Admin copy: "Showing only recaps awaiting employee review" / "Showing all recaps".
- Empty filtered state offers a way back to all recaps.
- The employee "Not reviewed" badge becomes orange-outlined.
- Floating mascot hides the shift/role block while Recaps is active and puts the
  filter button in that header row.
- Floating composer dead space tightens; the textarea still grows with the draft.
- Web employee + admin first, then the companion surfaces, then desktop admin.

## Global constraints

- No backend changes; filtering is over the recaps already returned.
- The review vocabulary lives in `packages/work-os-shared/src/recap-review.ts`.
- Never invent a second recap-status vocabulary on a surface.
- Icon-only controls have a plain-language `aria-label`/`title` and `aria-pressed`.
- Toasts are `role="status"` `aria-live="polite"` and respect reduced motion.
- Existing page contract remains: the companion stream pages on demand; enabling
  the filter may load the remaining pages because the employee explicitly asked
  to see the full filtered result.

## Task 1: Shared predicate and web employee filter

**Files:** `packages/work-os-shared/src/recap-review.ts`,
`test/work-os-recap-filter-web.test.mts`,
`src/modules/work-os/employee/EmployeeActivityRecaps.tsx`,
`src/modules/work-os/employee/ui.tsx`

**Steps**

1. Write `test/work-os-recap-filter-web.test.mts` with the shared-rule cases:
   inferred + ready → unfinished; inferred + preparing/failed → false;
   confirmed/amended (employee, admin, payroll_auto) → false; missing
   generation status still filters on `inferred`. Import
   `isUnreviewedRecap` from `../packages/work-os-shared/src/recap-review`.
   Run `node --import tsx --test test/work-os-recap-filter-web.test.mts`.
   Expected: FAIL, the export does not exist.
2. Add `isUnreviewedRecap` to `recap-review.ts`. Re-run.
   Expected: PASS.
3. Add a `variant` or outline treatment to the employee `StatusPill` for the
   inferred tone without changing other pills. Use `--status-warn` for the
   orange outline and keep the label text.
4. In `EmployeeActivityRecaps.tsx`: add a `ListFilter` icon control in
   `PanelHeader` actions, `aria-pressed`, active green outline, toast state, and
   filter the interval list with `isUnreviewedRecap`. Add the filtered empty
   state ("No unapproved recaps" + "Show all recaps").
5. Extend the same test with source assertions for the filter control,
   `aria-pressed`, both toast strings, and the filtered empty state.
   Run the test. Expected: PASS.
6. Commit: `feat(work-os): filter employee recaps to unapproved`.

**Verification:** the named test passes; `npx eslint` on the changed files.

## Task 2: Web admin recap filter

**Files:** `src/modules/work-os/admin/AdminEvidence.tsx`,
`test/work-os-recap-filter-web.test.mts`

**Steps**

1. Add a failing source assertion in the web test: the Activity recaps toolbar
   renders an awaiting-review filter with `aria-pressed`, uses
   `isUnreviewedRecap`, and the two admin toast strings.
   Run. Expected: FAIL.
2. Add the filter control to the `tab === "recaps"` toolbar, filter
   `intervals.data.intervals`, and add the filtered empty state ("No recaps
   awaiting employee review" + "Show all recaps"). Reuse the employee toast
   pattern, not a new notification system.
3. Run the test. Expected: PASS.
4. Commit: `feat(work-os): filter admin recaps awaiting review`.

**Verification:** the named test passes; `npx eslint` on the changed files.

## Task 3: Companion employee filter, header swap, badge, spacing

**Files:** `desktop/work-os-companion/src/ActivityIntervalList.tsx`,
`desktop/work-os-companion/src/AvatarApp.tsx`,
`desktop/work-os-companion/src/ActivityIntervalCard.tsx`,
`desktop/work-os-companion/src/app/views/ProgressComposer.tsx` (only if a prop is
needed), `desktop/work-os-companion/src/chat/chat.css`,
`desktop/work-os-companion/src/avatar.css`,
`desktop/work-os-companion/src/chat/conversation.css`,
`desktop/work-os-companion/src/*.render.test.ts`,
`desktop/work-os-companion/src/RecapFilterSurfaces.test.ts`

**Steps**

1. Add a failing render test for `ActivityIntervalList` that seeds one inferred
   and one confirmed recap, renders with `unreviewedOnly`, and expects only the
   inferred card plus the active toast copy. Run
   `npm run test -- ActivityIntervalCard.render.test.ts` in
   `desktop/work-os-companion`. Expected: FAIL, no such prop.
2. Add a source test for the floating header swap: when `avatarTab === "tasks"`,
   the shift/Employee block is not rendered and a filter control with
   `aria-pressed` is. Add a source assertion that the floating composer and the
   check-in snooze are gated on the Chat tab, like Administration. Run.
   Expected: FAIL.
3. Implement the shared companion filter control (icon button, green outline
   when active, pill toast) and wire the list in both surfaces. Lift the
   floating state into `AvatarApp` so the header button and list share it; the
   main companion list owns its own state. Hide the floating composer and
   check-in snooze whenever the Recaps tab is active, so the input bar exists
   only in Chat.
4. Auto-load remaining recap pages while the filter is on (bounded by the
   existing paging contract) so an older unapproved recap cannot hide.
5. Make the inferred provenance chip orange-outlined in `chat.css`, including
   dark theme through the existing `--color-warning` token.
6. Tighten the floating composer: `.avatar-chat` bottom padding 20px → 8px,
   `.avatar-composer-v2` top padding 12px → 6px, bottom dissolve 18px → 8px.
   Do not touch the textarea growth.
7. Run the two tests. Expected: PASS.
8. Commit: `feat(companion): filter recaps to unapproved and tighten composer`.

**Verification:** render tests pass; typecheck optional at this point.

## Task 4: Desktop admin evidence filter

**Files:** `desktop/work-os-companion/src/admin/EvidencePage.tsx`,
`desktop/work-os-companion/src/admin/*.render.test.ts`

**Steps**

1. Add a failing source/render assertion that the desktop Activity recaps list
   filters with `isUnreviewedRecap`, exposes the same toggle, and shows the
   filtered empty state. Run the desktop admin render test. Expected: FAIL.
2. Port the web admin control behavior to the desktop Evidence recaps list
   without changing the page's existing filters.
3. Run the test. Expected: PASS.
4. Commit: `feat(companion): filter admin evidence recaps awaiting review`.

## Task 5: Verification, changelog, review

**Files:** `desktop/work-os-companion/CHANGELOG.md`,
`desktop/work-os-companion/release-queue.json`

**Steps**

1. Run the focused web and desktop tests, `npm run work-os:typecheck`, then
   `npm run work-os:test`. Record the command and result in the ledger.
2. Run the floating fixture `?window=avatar&avatar-fixture=recorded-completion`
   at 400px and capture the Recaps tab with the filter off/on, the toast, the
   orange badge, and the tighter composer. Check keyboard focus, reduced motion,
   and the filtered empty state.
3. Run the production build if the changed surfaces require it.
4. Add one plain-language `## Unreleased` bullet and one `release-queue.json`
   record (single companion outcome, `macosSpecific: false`).
5. CodeRabbit one pass over the branch; fix still-valid findings.
6. Commit: `chore(companion): record recap filter outcome`.
