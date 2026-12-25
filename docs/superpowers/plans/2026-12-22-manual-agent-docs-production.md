# Manual Agent API Documentation Production Implementation Plan

> **For agentic workers:** Execute inline in the isolated `codex/manual-docs` worktree. Use the ledger task `aad61afc-d5c6-43a4-8d70-891535f4dfd8` for checkpoints.

**Goal:** Turn the approved Manual prototype and documentation corrections into the production Work OS Agent API landing page, employee and administrator guides, searchable endpoint reference, and consistent machine-readable documentation.

**Architecture:** Shared browser-safe documentation models under `src/modules/work-os/agent-api-*.ts` remain the single source for roles, scopes, errors, prompts, and endpoint lists. An OpenAPI-derived generated reference model adds contract-backed parameters, bodies, responses, and examples for the endpoint reference UI without a second hand-maintained endpoint catalogue. Server components pre-highlight code and pass only serialized view data to focused client islands (role switch, prompt copy, code tabs, endpoint finder, guide navigation).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, CSS Modules, Node test runner (`node:test` + tsx), `js-yaml` (generation/test only), Playwright for browser verification.

**Spec:** Approved Manual direction (PR #366, commits `94cdf519`, `df0537e1`, `8a106fc3`) plus the production brief and `docs/design/` guides.

## Global Constraints

- Manual palette: paper `#f5f3eb`, ink `#1b1d19`, cobalt `#304bd4`, lime `#d2fc64`, terminal `#1a1d1b`; warm cream stationery, editorial Inter, monospace technical annotations.
- No visible rendering of the hidden setup prompt; use `AGENT_API_AGENT_PROMPT` / `ADMIN_AGENT_API_AGENT_PROMPT` only for clipboard writes and never expose a fallback that shows it.
- Never show clipboard success before `navigator.clipboard.writeText` resolves; handle rejection, repeated clicks, role races, stale timers, and unmount.
- Role-specific state must update every dependent surface (token prefix, env, base URL, MCP URL, OpenAPI, prompt, guide link, scopes, endpoints, examples).
- Preserve canonical routes, metadata, session-aware header, legal links, public access, OpenAPI/llms routes, and all valid API behavior. No backend permission/schema/credential changes.
- Documentation claims must match implementation; report contract/runtime drift rather than hiding it.

## Review Focus

- Clipboard blocked or delayed: the prompt stays hidden, failure is understandable, retry works, and no stale success appears after a role switch or unmount.
- A deep-linkable role/operation URL restores the correct role, endpoint, and expanded detail after refresh without mixing employee and administrator credentials.
- Endpoint examples use only real response fields, valid UUID-shaped synthetic IDs, and accurate role-specific base/env/auth values.
- Narrow viewports (320/360/390/430/768/981px) keep controls usable with internal code/table scrolling and no document-level horizontal overflow.
- Documentation accuracy around deleted tasks, tombstones, 403/404 ordering, evidence defaults, idempotency, preview expiry, token binding, and MCP transport matches the runtime and OpenAPI.

---

### Task 1: Reconcile approved prototype corrections

**Files:**
- Add: `docs/prototypes/api-paper/*` (cherry-picked)
- Modify: `src/app/docs/agent-api/page.tsx`, `src/modules/work-os/agent-api-docs.ts`, `agent-api-llms.ts`, `employee/ApiDocs.tsx` (cherry-picked)
- Test: `test/work-os-agent-api-docs.test.mts`

- [x] **Step 1: Cherry-pick `94cdf519`, `df0537e1`, `8a106fc3` onto latest `origin/main`** in the `manual-docs` worktree.
- [x] **Step 2: Run focused baseline tests** (`agent-api-docs`, `agent-openapi`, `admin-agent-openapi`) to confirm the reconciled baseline.
- [x] **Step 3: Complete ledger subtask** `2c68cb4d-9c3d-4f43-a4b5-ccb7f1daecce`.

### Task 2: Accuracy corrections and shared documentation model

**Files:**
- Modify: `src/modules/work-os/agent-api-docs.ts`, `src/modules/work-os/admin-agent-api-docs.ts`, `src/modules/work-os/agent-api-llms.ts`, `src/modules/work-os/admin-agent-api-llms.ts`
- Modify: `docs/openapi/work-os-agent-v1.yaml`, `docs/openapi/work-os-admin-agent-v1.yaml`, `docs/AGENT-API.md`
- Add: `src/modules/work-os/agent-api-roles.ts`, `src/modules/work-os/agent-api-quickstart.ts`
- Test: `test/work-os-agent-api-docs.test.mts`, `test/work-os-agent-openapi.test.mts`, `test/work-os-admin-agent-openapi.test.mts`

- [x] **Step 1: Fix OpenAPI/runtime mismatches** (employee Evidence/Progress shapes, complete/reopen/delete/evidence responses, activity `data`, employee top-level list/cursor/403/404 descriptions, evidence idempotency header alternative; admin `/me` wording, `/people` role filter, activity responses, Evidence task detail shape, Preview state, evidence header alternative, record/window notes).
- [x] **Step 2: Update shared models** (token env constants, scope defaults and accurate grants, endpoint purposes/notes for visibility, cascade, tombstones, sections/groups, admin rules including preview-key replay nuance and self-review, settings steps).
- [x] **Step 3: Add role models and validated quickstart samples** (cURL, Node.js, Python, response) built from shared constants.
- [x] **Step 4: Update llms builders and `docs/AGENT-API.md`** from the shared models; keep `/docs/agent-api/llms.txt` 308 redirect.
- [x] **Step 5: Update drift tests and add accuracy assertions; run focused tests.**

### Task 3: OpenAPI-derived endpoint reference model

**Files:**
- Add: `scripts/generate-agent-api-reference.mjs`
- Add: `src/modules/work-os/agent-api-reference-types.ts`
- Generate: `src/modules/work-os/agent-api-reference.generated.ts`
- Add: `src/modules/work-os/agent-docs-data.ts`
- Test: `test/work-os-agent-reference.test.mts`

- [x] **Step 1: Write generator resolving OpenAPI `$ref`s, extracting parameters/body fields/responses, sample requests/success responses, flags (pagination/idempotency/preview/confirmation), and curated examples for open-ended responses.**
- [x] **Step 2: Generate and test drift, endpoint counts, schema-valid examples, UUID-shaped IDs, and no response fields absent from runtime/schema.**
- [x] **Step 3: Prepare server-side highlighted payloads for both roles.**

### Task 4: Manual shell, landing, quickstart, Copy prompt, endpoint reference

**Files:**
- Add components/styles under `src/modules/work-os/agent-docs/` (`DocsHeader`, `DocsFooter`, `BrandMark`, `CopyButton`, `CopyPrompt`, `RoleSwitch`, `CodeTabs`, `AgentApiLanding`, `EndpointReference`, CSS modules)
- Modify: `src/app/docs/agent-api/layout.tsx`, `src/app/docs/agent-api/page.tsx`
- Test: landing/route tests, new UI/static tests

- [x] **Step 1: Shell/header/footer with authentic mark, session-aware Dashboard/Sign in, role-aware OpenAPI link, legal links.**
- [x] **Step 2: Hero + role selector + access panel + Copy MCP URL + Copy prompt with exact approved interaction.**
- [x] **Step 3: Quickstart with validated cURL/Node/Python/Response tabs, copy, read-only labeling, token settings destinations.**
- [x] **Step 4: Searchable/filterable endpoint reference with scope filter, method filters, no-results, accordion details, examples, related operations, copy URL/link, `?role=&operation=` deep links, `/` shortcut and arrow-key movement.**
- [x] **Step 5: URL role persistence, role reset semantics, SSR content for `/docs/agent-api?role=admin`.**

### Task 5: Complete employee and administrator guides

**Files:**
- Add: `src/modules/work-os/agent-docs/EmployeeGuide.tsx`, `AdminGuide.tsx`, `GuideShell.tsx`, `GuideNav.tsx`, `GuideParts.tsx`, guide CSS
- Modify: `src/app/docs/agent-api/user/page.tsx`, `src/app/docs/agent-api/admin/page.tsx`
- Remove/replace: old `ApiDocs.tsx`/`AdminApiDocs.tsx`/`GuideSwitch.tsx` docs UI after reference updates
- Test: guide content/nav/route tests

- [x] **Step 1: Guide masthead, role switch links, desktop nav rail with grouped sections + active scrollspy, mobile contents disclosure, quick-reference aside.**
- [x] **Step 2: Employee guide sections** (overview, get-token, first-call, agent-setup, access, scopes, tasks, evidence, limits, batch, endpoints, errors, mcp) with substantive accurate copy and shared data.
- [x] **Step 3: Administrator guide sections** (overview, get-token, first-call, agent-setup, scopes, preview-confirm, tasks, eods, limits, endpoints, errors, mcp).
- [x] **Step 4: Deep-link heading anchors with copy link, responsive tables, code blocks, prev/next.**
- [x] **Step 5: Verify no visible setup prompt in guide DOM.**

### Task 6: Verification, convergence, PRs

**Files:**
- Add: focused production tests, verification record under `docs/verification/`
- Converge changed files by content to dedicated `agent-os` worktree branch

- [x] **Step 1: Run focused tests, typecheck, lint, production build, full applicable suite.**
- [x] **Step 2: Browser QA with Playwright at required widths, clipboard success/failure/race/reset, search/filter/shortcuts/deep links/keyboard/reduced motion; capture screenshots and recording.**
- [x] **Step 3: Recheck TestSprite availability without reconfiguration; run CodeRabbit review and fix valid findings.**
- [x] **Step 4: Commit/push `codex/manual-docs`, open draft PR; comment on/reconcile PR #366.**
- [x] **Step 5: Create `agent-os` worktree from latest `origin/main`, port shared changes file-by-file preserving agent-os-specific files, run checks, push and open draft PR.**
- [x] **Step 6: Leave local preview running; update ledger subtasks and deliver audit/evidence.**
