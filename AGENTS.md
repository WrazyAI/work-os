<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may
all differ from your training data. Read the relevant guide in
`node_modules/next/dist/docs/` before writing any code. Heed deprecation
notices.
<!-- END:nextjs-agent-rules -->

# Work OS agent instructions

Work OS is the Next.js 16 web app plus the Tauri desktop companion in this
repository. Agent OS is a separate repository/checkout that supplies the
deployed platform shell and local runner. Reconcile the two by content, never
by git merge or bulk tree copies.

## Always report status plainly

The operator manages many agents and long sessions and should never have to ask
for a status update or remind the agent what was originally requested. At the
end of every task, milestone, PR, or deployment response, include a short
plain-language status summary without being asked.

- Lead with the outcome in one sentence: what is now done, deployed, or blocked.
- Restate the original request in one short sentence when the session was long
  or the response is a status update.
- List the concrete changes or deployed behavior in 2-5 short bullets, using
  everyday words. Avoid file names, commit hashes, internal tool names, and
  unexplained acronyms unless the operator needs them to act.
- State the live status clearly: merged, deployed and where, verified, not yet
  deployed, or still running. Include anything still open or blocked.
- Write short, speakable sentences that read naturally aloud. Keep the summary
  compact (about 10 lines at most), with no nested lists or long paragraphs.

Use a form like:

> **Status: <plain outcome>**
> - **Asked:** <one-line original request>
> - **Changed / deployed:** <short plain bullets>
> - **Live status / verification:** <what passed and where it is live>
> - **Still open:** <blockers or next actions; write "None" if clear>

If work is still running, say what is running and what happens next instead of
waiting for the operator to check in.

## Execution strategy: Superpowers, delegation, and long-running tasks

**Default to one main agent executing the work.** Optimize for a correct,
verified result with minimal elapsed time, repeated exploration, and token cost.
Task duration or the number of plan steps alone is not a reason to delegate.

- **Small, clear change:** investigate, edit, and run focused checks directly.
  Avoid spawning agents merely to search files, write a plan, or run tests.
- **Long or multi-step but tightly coupled change:** keep a short, ordered plan
  and implement it inline with the main agent. When using Superpowers, prefer
  `superpowers:executing-plans` over a fresh implementer per step. Keep working
  through authorized steps; do not stop simply because a task takes many steps.
- **Genuinely independent workstreams:** consider
  `superpowers:subagent-driven-development` for substantial independent plan
  tasks, or `superpowers:dispatching-parallel-agents` for distinct investigations.
  Use these only when independence and expected quality/speed benefit justify
  fresh contexts, coordination, integration, and review overhead.
- **Independent scrutiny:** for risky architectural, security, authorization,
  concurrency, or data-integrity changes, use an independent, bounded review of
  the requirements, diff, and test evidence. Do not automatically dispatch a
  reviewer for each small edit or repeat a completed CodeRabbit review.
- **Delegation ceiling:** start with at most two concurrent workers and expand
  only for demonstrably independent, substantial work. Never run simultaneous
  implementers on overlapping files or shared mutable state; never allow
  workers to recursively spawn more agents by default.

Before dispatching, identify the exact outcome, file and interface boundaries,
known architectural facts, acceptance tests, and a concise handoff. Pass verified
context and pointers to relevant files, not the entire conversation or a vague
instruction to rediscover the repository. Give independent reviewers the
original requirements and evidence without preloading the implementer's verdict.
The main agent owns integration, test results, and the final claim of completion.

For work that spans many steps or context compactions, maintain one recoverable
plan/checkpoint in the existing project tracking mechanism. Record completed
steps, exact files and commits, verification results, decisions, blockers, and
the next action. Resume from that evidence instead of restarting discovery or
repeating completed work. Timebox uncertain exploration by an evidence-based
stopping condition; escalate only real blockers or decisions that require user
authorization. Never fabricate progress or skip a required gate to save tokens.

These guidelines select *whether* a Superpowers execution skill is appropriate;
once a skill is deliberately invoked, follow its required procedure. Explicit
user instructions and this repository's worktree, ledger, safety, review,
deployment, and release requirements remain in force. Avoid duplicate reviews
and verification, but never weaken the checks required for the affected change.

## Before editing

1. `git fetch origin` and branch a dedicated worktree from the latest `main`:

   ```bash
   git worktree add /home/maigreeks/projects/.worktrees/<task-slug> \
     -b codex/<task-slug> origin/main
   ```

   Link dependencies from an existing worktree; do not run `npm install` while
   a dev/prod server is running (it corrupts the Turbopack cache).

2. Create or reuse a ledger task before user-requested investigation,
   implementation, deployment, integration, or external action. Use
   `scripts/work-os-ledger.mjs`; if access fails, report the exact blocker
   instead of doing untracked work. **TASKS** is the progress ledger. **EOD
   Report** is a project, not a task: each report is a task named
   `<Full Name><MM/DD/YYYY>`, and drafting never authorizes submission.
3. For UI work, read the short `design.md` index and
   `docs/design/foundations.md`, then only the area/pattern guides relevant to
   the change. Follow their `Requires` fields; load conditional links only when
   the named behavior is affected. Do not read or concatenate the whole guide
   set. The index, shared foundations, focused guides, and applicable design
   exceptions together are the canonical companion and web blueprint. Revisit
   the routing when a shared component or style change affects another surface.
4. Read `desktop/work-os-companion/CHANGELOG.md` and skim recent `main` commits
   when reconciling work another agent may have landed.

### Daily commit and push checkpoints (mandatory)

Never leave substantive changes uncommitted across sessions or UTC days. At the
end of each milestone—and at least once per UTC day on any active task
worktree—commit working changes (or an explicit `wip(<scope>): <status>`
checkpoint commit documenting current state, remaining work, and blockers) to
your dedicated `codex/*` task branch and push it to `origin` (opening a Draft
PR if none exists yet) so remote history reflects daily progress. Before
pausing or handing off a worktree, verify `git status --short` is clean and
never push WIP checkpoints directly to `main`.

## Commands

Use the native WSL Node toolchain, never Windows `node.exe` / `npm.cmd` or a
PATH that resolves into `/mnt/c`:

```bash
export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH
```

| Task | Command |
|---|---|
| Typecheck | `npm run work-os:typecheck` |
| Full Work OS suite | `npm run work-os:test` (about 13 minutes; 11 opt-in PG tests skip by default) |
| Focused test | `node --import tsx --test test/<file>.test.mts` |
| One named test | `node --import tsx --test --test-name-pattern "<phrase>" test/<file>.test.mts` |
| Lint changed files | `npx eslint <files>` |
| Production build | `npm run build` |
| Work OS migration | `npm run db:apply:work-os` |
| One explicit migration | `npm run db:apply -- <migration.sql>` |

- The 11 PostgreSQL tests run only with
  `WORK_OS_TEST_POSTGRES_URL=<disposable-url>` and
  `WORK_OS_TEST_POSTGRES_DISPOSABLE=1`.
- `npm run work-os:test` runs the migration test plus the Work OS, desktop,
  Agent OS surface, and route-contract suites. A focused pass is not a
  substitute for it before a merge.
- TestSprite is installed at
  `/home/zahemen/.nvm/versions/node/v24.20.0/bin/testsprite`; invoke it with
  that toolchain on PATH. Auth is already configured: never re-run
  `testsprite setup`. Projects: **Work OS Companion**
  `e8fa6d35-586c-47a7-a69c-13e6b8552a0b` (frontend) and **Work OS Web API**
  `e35f94fb-0e9d-42f5-8eba-a5a5e13683b7` (backend). Stored frontend plans use
  `e2e-verify@wrazyos.com`; if its sign-in fails, rotate it with
  `tsx scripts/rotate-e2e-fixture.mts --password-file <secret> --apply` and
  refresh the project credential.
- CodeRabbit: one pass per completed task batch, not per commit. Run
  `/home/zahemen/.local/bin/coderabbit review --agent --base-commit <base>`,
  fix every still-valid finding, and re-run only when a fix materially changes
  the reviewed surface.

## Package boundaries

- `src/app/` — Next.js routes and pages. `src/lib/` — server logic.
  `src/modules/work-os/` — shared wire types (type-only imports are safe for
  the companion). `src/proxy.ts` — request proxy.
- `desktop/work-os-companion/` — Tauri app, React UI, Rust commands, ACL
  permissions. Version metadata lives in `package.json`, `tauri.conf.json`, and
  `Cargo.toml`.
- `supabase/migrations/` — database migrations; `test/` — `node:test` suites;
  `scripts/` — operations and deploy helpers.
- Agent OS-unique paths (`cron/`, `local-seo/`, `config/hermes/`, notebooks,
  legacy agent routes) are not Work OS surfaces. Leave them alone.

## AI surfaces

- `src/lib/work-os-ai-model.ts` is the single source for model choice,
  OpenRouter provider routing, reasoning effort, token budgets, timeouts, and
  usage logging. Use `aiRequestBody(model, body)`; do not build a second
  OpenRouter client or hardcode a different model.
- Employee chat: `src/lib/aiInterpret.ts` returns strict JSON with `reply`,
  `claims`, and `operations`; the route is
  `src/app/api/work-os/me/interpret/route.ts`. Questions answer in `reply` and
  never authorize a mutation.
- Admin Otto: `src/lib/work-os-admin-otto-intent.ts` returns `{ reply,
  intent, operation, steps }`; `src/lib/work-os-admin-otto-chat.ts` executes
  typed reads under admin authorization; `src/lib/work-os-admin-otto-summary.ts`
  writes the grounded reply from the real result. Task operations (assign,
  delegate, add/remove co-assignee, create, complete, reopen) create a durable
  preview and never execute from the model; only the session-bound confirm
  route applies a preview after the administrator confirms. A turn may carry up
  to eight ordered steps; an independent batch prepares all previews, while a
  dependent operation waits for its prerequisite to be recorded and still
  requires a new confirmation. No messaging, EOD approvals, impersonation, or
  employee decision controls. New chat durably fences the discarded thread,
  request, and unconfirmed previews before the client clears it; recorded work
  is never reverted.
- Do not reintroduce deterministic greeting/capability reply tables in admin
  chat. The model answers conversation; the server owns name resolution, typed
  reads, source filters, and grounded summaries.
- Admin EOD/report questions must use the `eods` / `reports` source filters, not
  the broad `records` projection. Pronoun/follow-up reads use the server's
  `context` target, never model-invented person ids.

## Data and auth

- Auth is Better Auth over Neon Postgres (`src/lib/auth.ts`). Files under
  `src/lib/supabase/` are compatibility helpers; their names do not prove
  Supabase Auth, Storage, Realtime, or service-role behavior is active.
- Object storage uses the R2/local adapter in `src/lib/db/storage.ts`. Keep
  Node storage imports lazy/bundle-safe.
- The proxy's session-cookie presence check is local and cheap; protected routes
  must verify authoritative sessions and scope reads/writes to the authorized
  user and organization. Cookie presence is not authorization.
- Preserve bearer, updater-download, desktop CORS, and public-route contracts.
  Large upload routes authenticate themselves and stay out of proxy body
  buffering.
- Before any database write, verify the resolved host. The migration resolver
  prefers `MIGRATION_DATABASE_URL`, then `DATABASE_URL_UNPOOLED`, then
  `DATABASE_URL`. On an established database apply only the new additive
  migration; never replay the historical set.

## Product invariants

- Activity inference must not create `work_check_ins` rows or advance
  `last_substantive_update_at`. Read the cadence/interval code before changing
  defaults. The active check-in cadence defaults to 60 minutes
  (`WORK_OS_CHECK_IN_INTERVAL_MINUTES`, 5–240); the first follow-up defaults to
  75 minutes. Per-person overrides live in `config/work-os.local.json`.
- Interval recaps are one evidence-bounded recap per due check-in. Confirm or
  amend queues one bounded next-step generation pass; proposals are never
  auto-applied. Keep `performed` (employee's own work) distinct from
  `triggered` (consequence of their work) in GitHub evidence.
- The mascot's identity/art lives in
  `desktop/work-os-companion/src/mascot.ts`. Render it through the shared
  `MascotMark` and configured chat crop; never hardcode agent identity or art.
- Every Tauri command needs an ACL grant for each invoking window. Keep
  window-specific commands in window-specific modules; companion ACL and mascot
  guard tests must stay green.
- Keep fonts self-hosted and avoid render-blocking external resources.
- Never `npm install` while a server is running. If the Turbopack cache is
  corrupted, remove `.next` and rebuild/restart.

## Verification

- For an installed Windows companion, first inspect its mounted local files under
  `/mnt/c/Users/<user>/AppData/Local/com.wrazy.workos.pilot/` when available:
  `app-info.json` identifies the running build and `logs/diagnostics/` holds logs.
  Older builds expose version via the installed executable's Windows VersionInfo.
  Do not infer the installed version from this checkout or ask for uploads before
  checking local access. See `docs/companion-local-diagnostics.md`.
- Run the focused tests for the touched files, then `work-os:typecheck`, then
  the full `work-os:test` before merging or deploying.
- UI changes require rendered desktop and narrow checks, loading/empty/dense/
  error/keyboard/focus/reduced-motion states where applicable, plus TestSprite
  when a reusable fixture exists or is needed anyway. A successful build or
  static assertion is not visual acceptance.
- Treat a backend harness "pass" as lint unless it executed the code; run the
  same test directly or drive the API/DB. Live probes are the primary evidence
  for provider, runner, and state-machine behavior: read-only first, then the
  smallest write that proves the path.
- Review effort belongs on security, tenant isolation, data correctness and
  attribution, and state transitions. Report tool latency separately from
  engineering time.
- The floating companion has a token-free DEV fixture:
  `?window=avatar&avatar-fixture=recorded-completion`. Use it for avatar
  surface checks; keep the live `?window=avatar&token=` path for end-to-end.

## Deployment and convergence

- Work OS is authoritative for its product design, companion, Work OS routes
  and libraries (`src/app/api/work-os/**`, `src/lib/work-os-*`), tests, and
  release workflow. Agent OS is authoritative for its deployed platform shell
  and operational surfaces.
- Shared paths are `src/`, `desktop/`, `supabase/`, `test/`, `scripts/`, and
  root configs. Before changing one, compare the other remote by content
  (`git fetch agentos && git diff agentos/main origin/main -- <path>`), port
  behavior per file, and preserve structural refactors and repo-unique files.
  Never force matching history, use `rsync --delete`, `git read-tree`, or
  `git clean` across the repositories.
- `packages/work-os-shared` is the exception: Work OS owns it outright and
  Agent OS consumes it read-only. Change it here first; Agent OS then runs
  `node scripts/work-os-shared-sync.mjs pull --from <work-os checkout>`, which
  copies the package from a Work OS commit and pins that commit plus file hashes
  in `packages/work-os-shared/sync-manifest.json`. Agent OS CI runs `check` and
  fails on any local edit. Move shared logic into this package by domain
  (payroll first), leaving re-exports at the old `src/lib` paths until callers
  move; database and auth access is passed in, never imported by the package.
- Do not replace Agent OS's `src/app/layout.tsx`, `next.config.ts`,
  `src/proxy.ts`, `scripts/redeploy.sh`, platform components, or platform
  routes with Work OS variants. Work OS's standalone layout and
  `next.config.mjs` belong here.
- Work OS server changes deploy through the Agent OS checkout on the VPS.
  Read the host and SSH key path from the private Agent OS repo
  (`git fetch agentos && git show agentos/main:docs/vps-access.md`); never
  commit them here. Use `npm run redeploy` (atomic staging build, swap, restart,
  asset checks, rollback on failure). Never build over a running server's
  active `.next` tree. Verify the deployed commit, assets, and a representative
  live flow afterward.

### Companion release cadence (mandatory)

Work OS ships desktop companion installers/updaters on two channels that share
one canonical version line (**Stable** for employees, **Nightly** for developer
testing). Web deployments do not use this threshold. Read
`docs/companion-release-policy.md` before preparing or promoting a companion
release.

- **Two channels, one version line:**
  - **Nightly (`work-os-companion-nightly-v<displayVersion>`):** Developer test
    channel. Ships automatically after **five distinct, completed and verified
    employee-facing features or fixes** since the last published companion
    release (Nightly or Stable).
  - **Stable (`work-os-companion-internal-v<displayVersion>`):** Main employee
    channel, promoted roughly once a week on Fridays **only on explicit
    operator decision** (never automatic). Promoting a Nightly version (for
    example `0.5.53`) ships that **exact version `0.5.53`** to Stable with
    version parity — never an extra version bump.
- **Platform build rules:**
  - **Stable** always ships both **Windows and macOS** universal packages.
    Promoting a Nightly rebuilds the Windows packages from that Nightly's exact
    commit with Stable branding (Nightly installers carry the Nightly icon) and
    builds the missing universal macOS package from the same commit. Version
    parity is preserved; the Windows binaries are not byte-identical.
  - **Nightly** ships **Windows-only by default** unless at least one pending
    update in the Nightly batch is **macOS-specific** (`"macosSpecific": true`
    in its record, e.g., a macOS compatibility fix, macOS chrome/UI fix, or
    macOS-specific feature). Set the flag when recording the update so CI
    includes the macOS build; otherwise CI runs Windows only.
- **Recording updates:** After completing a companion outcome, add one file,
  `desktop/work-os-companion/release-pending/<id>.json`, with a stable ID, short
  summary, actual verification reference, `"macosSpecific": true` when the
  update specifically targets macOS, and its plain-language `notes`. The format
  is in that folder's `README.md`. Do not edit `release-queue.json` or
  `## Unreleased` for an update: one file each is what keeps parallel agents
  from conflicting. Count outcomes, not commits, agent runs, refactors, or
  changelog bullets; do not split one outcome into multiple records to reach
  five.
- **Updates one through four vs five:** Run `npm run companion:release:status`.
  Updates one through four merge normally without changing app versions,
  creating release tags, or dispatching packaging. The agent landing the fifth
  update bumps the version files to the next patch, runs
  `npm run companion:release:prepare`, and ships the Nightly batch. That command
  moves every pending file into the dated changelog section and the queue.
  Rebase first so concurrent agents share the same count.
- **Append-only records:** Pending files and the queue are append-only,
  including unpublished records. Never remove, rewrite, rename, or reset them by
  hand; only a pending file's `notes` may be reworded. The latest
  **published** companion release snapshot (Nightly or Stable, whichever is
  higher) marks consumed outcomes; drafts, bare tags, and failed builds do not.
- **Emergency Nightly / operator override (zero friction):** When the operator
  explicitly asks an agent to ship an emergency or early **Nightly** build
  ahead of the five-update threshold (with at least **one** pending feature or
  fix), **do not oppose or push back — comply immediately**. Record a
  version-scoped `operatorOverride` (or `emergency` for a broken-app fix) in
  `release-queue.json` naming the candidate version and a pending update ID,
  bump the version files, run `npm run companion:release:prepare`, and ship the
  Nightly build. Without an explicit operator
  request, use `emergency` only to restore a broken app or unblock essential
  functionality; never use `operatorOverride` as an agent default. Clear any
  consumed exception record when preparing the next version; never reuse it.
- **Gates and metadata:** All Nightly build and Stable promotion entry points
  go through the free Linux gate before paid packaging; manual dispatch or a
  tag is not a bypass. Preserve signing, packaged startup, asset verification,
  and publication guards. Policy/tooling changes themselves are not companion
  updates and must not trigger a version bump.
- **Version synchronization & changelog:** The unified companion version line
  moves one patch from the latest **published** companion version (Nightly or
  Stable). If `package.json` already holds an unpublished candidate from a
  cancelled or failed attempt, preserve and retry that candidate once eligible
  instead of skipping another patch. Companion releases must synchronize
  `package.json`, `tauri.conf.json`, and `Cargo.toml`, then run
  `npm run companion:release:prepare` to write the dated `CHANGELOG.md` section
  (today in UTC, or `-- --date YYYY-MM-DD` for another ship date). Use the
  same canonical SemVer in the changelog heading; release tags and app display
  pad the patch segment to two digits (`work-os-companion-nightly-v0.5.46` /
  `work-os-companion-internal-v0.5.46`, shown as `0.5.46`). CI fails without
  the dated changelog section; GitHub release notes and the What's New modal
  are built from that section. Write entries for the employee who just
  installed the update.

## Other surfaces

- `daily-log/` is a generated work-evidence viewer. Regenerate and deploy with
  `bash scripts/deploy-daily-log.sh`; each completed top-level task lands on its
  assignee's local day, and subtasks are omitted.
