# My Day Up next Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring prototype C to the desktop companion so an employee can act on one task without scanning the dashboard.

**Architecture:** The authenticated server shortlists work and validates Otto’s choice. One companion controller resolves private pins, caches suggestions and supplies both the dashboard and employee Tasks. Keep existing task actions, attendance, focus, weekly data and platform shell.

**Tech Stack:** TypeScript, Next.js route handlers, existing Work OS AI configuration, React, Tauri, CSS, node:test and Vitest.

**Spec:** [Approved design](../specs/2026-12-15-my-day-up-next-design.md)

## Global Constraints

- Installation-local, organization- and person-scoped pins; day-scoped choices and suppressions. No new database or external client.
- One task, up to 12 candidates, five-row preview. No mutations from AI. No blocking the queue on AI.
- Two columns at 995px including the rail. Inspect 390, 995, 1024 and 1440 widths. Web Today is outside this change.
- Preserve employee authorization, task capabilities, provider confirmation, keyboard access, reduced motion, themes and configured mascot.

## Review Focus

1. Co-assigned task becomes inaccessible while a response is in flight: no title leak or replacement pin.
2. Malicious title or fabricated reason: expose only validated facts or abstain.
3. Pin absent from a partially loaded page during restart: resolve by ID, retain on transient failure.
4. Dismissal followed by a refresh near midnight: suppress for the employee's local day only.
5. Completing a lifted task fails while another queue is selected: retain retry, stable focus and totals.

### Task 1: Bounded employee recommendation

**Files:** create `src/lib/work-os-up-next.ts`, `src/app/api/work-os/me/up-next/route.ts`, `test/work-os-up-next.test.mts`.

**Interface:** `POST /api/work-os/me/up-next` with `{ excludedIds: string[] }` returns `{ date: string, choice: { taskId: string, reason: string, evidence: string } | null }`. Never accept client-supplied employee, date, focus or task facts.

- [ ] Write tests for plan-linked older tasks, excluded IDs, blocked/pending/child records, ties, foreign assignments, invalid IDs, prompt-like titles, abstention and timeout. Assert `shortlist(input).length <= 12`, `validateChoice(fabricated, candidates) === null` and unauthorized calls make zero model requests.
- [ ] Run `node --import tsx --test test/work-os-up-next.test.mts`; expect missing module.
- [ ] Implement `shortlist(input: DayInput): Candidate[]` and `validateChoice(raw: unknown, candidates: Candidate[]): Choice | null`. Use employee-scoped current reads and resolve missing plan-linked tasks through authorized details. Apply spec ordering and stable ID tie break. Use evidence codes to render factual copy, never arbitrary model prose.
- [ ] Implement `POST(req: Request)` using the same access check as `me/day`, existing AI configuration, bounded exclusions, timeout and usage logging. Revalidate selection before return, no shared HTTP cache. Preserve access errors; degrade provider failures to abstention.
- [ ] Repeat the focused test; expect pass. Check authenticated and unauthorized responses against a local test server.
- [ ] Commit `feat: suggest one authorized next task with grounded evidence`.

### Task 2: Private pins and race-safe choices

**Files:** under `desktop/work-os-companion/src/` create `upNext.ts`, `useUpNext.ts`, `upNext.test.ts`, `useUpNext.interaction.test.tsx`; modify `App.tsx`, `taskSurfaces.tsx`.

**Interface:** `useUpNext(input: UpNextInput): UpNextController` consumes active day access, date, saved plan/focus revision, current tasks, pending actions and existing API transport. Returns `task: TaskRow | null`, `source: "pin" | "otto" | null`, `reason`, `status`, `pin(task)`, `unpin()`, `dismiss()`, `retry()`, `canPin(task)`.

- [ ] Test restart, lost assignment, partial pages, offline retry, account switch, pin replacement mid-request, suppression rollover, edited plan and stale completion. Assert `controller.task?.id === manual.id` after a late result; `expect(request).toHaveBeenCalledTimes(1)` across unchanged refreshes.
- [ ] Run `npm --prefix desktop/work-os-companion test -- upNext.test.ts useUpNext.interaction.test.tsx`; expect missing controller.
- [ ] Implement scoped storage with stable IDs only for pins, daily suppression and choice records, no stored titles. Resolve missing records via `GET /api/work-os/me/tasks/[taskId]`. Distinguish confirmed removal from unavailable data and pending writes.
- [ ] Mount one controller in `App.tsx`; fence asynchronous work by scope, revision and user intent, deduplicate in-flight requests and recheck eligibility. Supply pin actions to employee Tasks and both dashboard states. No admin or child pins.
- [ ] Repeat focused tests; expect pass, including no requests while pinned and no previous scope on first render.
- [ ] Commit `feat: keep private Up next pins across companion sessions`.

### Task 3: Responsive My Day

**Files:** under `desktop/work-os-companion/src/` modify `DashboardSurface.tsx`, `styles/dashboard.css`, `App.tsx`, `DashboardSurface.render.test.ts`, `DashboardSurface.workdayDetails.interaction.test.tsx`; create `DashboardUpNext.interaction.test.tsx`. Update `docs/design/areas/dashboard.md`.

**Interface:** `DashboardSurfaceActions` receives `upNext: UpNextController`; `UpNextRow` shares existing task open, complete, pending and retry handlers. Use `previewRows(tasks: TaskRow[], liftedId: string | null): TaskRow[]` before rendering.

- [ ] Add tests for pin/replace/dismiss, fallback, duplicate removal, dates, keyboard return, failed completion across tabs and both shift states. Assert `previewRows([a,b,c,d,e,f], a.id)` equals `[b,c,d,e,f]` without changing totals.
- [ ] Run `npm --prefix desktop/work-os-companion test -- DashboardSurface DashboardUpNext`; expect missing row or behavior.
- [ ] Compose heading and Add task, urgent actions, Up next and queue; keep menus, tab keyboard behavior, loaded counts, sync feedback and View all tasks. Use separate interactive controls for title, checkbox and pin. Preserve honest counts when a lifted task is outside the selected tab.
- [ ] Move real shift instrument, details, wrapping focus, check-in help, count links and weekly charts into the margin. Keep provider states, pre-shift and macOS paths. Retain shell controls and chat. Scope styles to My Day; move secondary details below queue at narrow widths. Document the departure from the band.
- [ ] Repeat focused tests; expect pass. Inspect rendered states per spec, including 995×768 without scrolling, long copy, no pin, motion preferences, dark/light, empty and provider errors.
- [ ] Commit `feat: center My Day on one actionable task`.

### Task 4: Integration and release checkpoint

**Files:** `desktop/work-os-companion/CHANGELOG.md`, `desktop/work-os-companion/release-queue.json`, this plan and the implementation ledger.

- [ ] Verify the full recommendation → pin → restart → completion sequence, plus dismissal and failed completion, with the companion fixture and authenticated provider when available. Run relevant TestSprite flows. Record exact evidence and any blocked live checks.
- [ ] Run changed-file ESLint, companion tests, `npm run work-os:typecheck` then `npm run work-os:test`; require clean results before merge. Check ACL and mascot guards. Review the integrated diff once with CodeRabbit and independently check authorization and race handling.
- [ ] Once verified, append one outcome and one Unreleased note. Run `npm run companion:release:status` and follow `docs/companion-release-policy.md` for the actual count. Coordinate the server rollout before enabling suggestions; missing server support must leave pins usable.
- [ ] Commit `docs: record verified My Day outcome`, push the task branch, update draft PR #318 and ledger. Record deployment status separately.

### Integration checkpoint — 2026-12-15

Implementation through `3626e4ba`. The recommendation alone opts into reading plan blockers. The companion derives labels from validated evidence rather than trusting cached text. Manual selection changes invalidate outstanding requests immediately.

- 41/41 recommendation, employee backend and route-contract tests passed, including the two failures on the first PR run. Companion production build and 29/29 focused checks passed. Two files that timed out during the broader companion run passed on separate rerun.
- Browser preview: 390, 995, 1024 and 1440px with no horizontal overflow. At 995px the first task starts 125px from the top. Checked pin/unpin, empty and dense queues, menus, disclosures, keyboard and reduced motion.
- Live model checked with synthetic tasks. A signed-in employee flow is outstanding; TestSprite rejected its expired key. Track full-suite and rollout status in PR #318 and ledger task `0f9a96b0-54cb-4b49-bda4-a083a7f06b93`. Roll out the server before shipping recommendations. Queue count: four of five, no packaging.
