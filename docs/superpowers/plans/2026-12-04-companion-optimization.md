# Desktop Companion Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (recommended for this repo: tasks share `main.tsx`, `App.tsx`, and test guards) or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all eight optimization findings from the 2026-12-04 companion audit (ledger task `54d413a3-820b-4e82-9e60-c2acf3e3a440`) without changing what employees see or how check-ins, voice, and monitoring behave.

**Architecture:** The floating companion gets its own JS/CSS entry so it stops downloading the main workspace; rarely shown code (Lottie player, Insights/Review/Evidence views) loads on demand; the hidden main window stops re-rendering a 30-second clock; the avatar caches its membership gate; the thinking timer paints without React re-renders; the Rust app gets a release profile; and shipped media gets smaller.

**Tech Stack:** React 19, Vite 7 (Rollup), Vitest 5, Tauri 2 (Rust), node:test, Playwright (screenshot diffs), ffmpeg/cwebp.

## Global Constraints

- Work only in `/home/maigreeks/projects/.worktrees/companion-optimization` on branch `codex/companion-optimization`.
- Node: `export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH`. Never Windows `node.exe`. Never `npm install` while a server runs; link `node_modules` from an existing worktree.
- Keep `--disable-background-timer-throttling` (and the other two flags) on both `main` and `avatar` windows. `test/work-os-startup-windows.test.mts` guards it: voice completion needs it, and WebView2 requires identical browser args for windows sharing an environment.
- Keep the main window's App **eager inside its own entry**. `docs/performance-implementation.md` §G records that lazy-loading App behind a Suspense fallback fragmented startup and was rejected; this plan routes by window *before* React renders instead.
- The `?window=avatar` URL contract stays (tauri.conf, dev fixtures, `scripts/verify-mascot-sync.cjs`, tutorial-film scripts all use it).
- Mascot art goes through `src/mascot.ts` / `MascotMark`; never hardcode it.
- No visual change. Every UI task ends with a before/after screenshot comparison.
- Activity inference, check-in cadence, voice, uploads, and monitoring ownership code are untouched apart from the specific lines named below.
- One release-queue record and one `## Unreleased` changelog note for the whole batch (one employee-facing outcome: a lighter, faster companion). No version bump unless `npm run companion:release:status` says this is the fifth update.
- CodeRabbit once at the end of the batch; full `npm run work-os:test` before merge.

## File map

| File | Change | Responsibility |
|---|---|---|
| `desktop/work-os-companion/src/main.tsx` | Rewrite | Boot diagnostics/theme, pick window, dynamic-import one entry |
| `desktop/work-os-companion/src/entries/windowKind.ts` | Create | Pure `isAvatarWindow(search)` |
| `desktop/work-os-companion/src/entries/appEntry.tsx` | Create | Main-window CSS, App, DEV previews, query persistence, render |
| `desktop/work-os-companion/src/entries/avatarEntry.tsx` | Create | Avatar-only CSS, AvatarApp, render |
| `desktop/work-os-companion/src/entries/entrySplit.test.ts` | Create | Guard: avatar entry never pulls App or workspace CSS |
| `desktop/work-os-companion/vite.config.ts` | Modify | `manualChunks` for vendor/icons |
| `desktop/work-os-companion/src/CheckedMoment.tsx` | Modify | Thin wrapper, lazy player |
| `desktop/work-os-companion/src/CheckedMomentPlayer.tsx` | Create | Lottie player (moved code) |
| `desktop/work-os-companion/src/App.tsx` | Modify | Lazy Insights/Review/Evidence; visible clock; `clockIn` uses `Date.now()` |
| `desktop/work-os-companion/src/app/hooks/visibleTicker.ts` | Create | Pure ticker that pauses while hidden |
| `desktop/work-os-companion/src/app/hooks/visibleTicker.test.ts` | Create | Ticker tests |
| `desktop/work-os-companion/src/avatarMembership.ts` | Create | TTL cache for the avatar membership gate |
| `desktop/work-os-companion/src/avatarMembership.test.ts` | Create | Cache tests |
| `desktop/work-os-companion/src/AvatarApp.tsx` | Modify | Use membership cache |
| `desktop/work-os-companion/src/AvatarThinking.tsx` | Modify | Paint elapsed via ref |
| `desktop/work-os-companion/src-tauri/Cargo.toml` | Modify | `[profile.release]` |
| `desktop/work-os-companion/public/guides/*.jpg` → `*.webp` | Convert | Smaller posters |
| `desktop/work-os-companion/src/guideFilms.ts` | Modify | Poster paths |
| `desktop/work-os-companion/public/work-os-companion.png` | Remove (if Task 8 Step 1 confirms unused) | — |
| Existing guard tests | Modify | Point main.tsx assertions at the entry that now holds the code |

---

### Task 0: Setup and baseline measurements

**Files:** none committed except the ledger subtasks.

- [ ] **Step 1: Link dependencies**

```bash
cd /home/maigreeks/projects/.worktrees/companion-optimization
ls -d /home/maigreeks/projects/.worktrees/*/node_modules /home/maigreeks/projects/.worktrees/*/desktop/work-os-companion/node_modules 2>/dev/null
# pick the most recent worktree that has both, then:
ln -s <that-worktree>/node_modules node_modules
ln -s <that-worktree>/desktop/work-os-companion/node_modules desktop/work-os-companion/node_modules
```

- [ ] **Step 2: Add ledger subtasks under the audit task**

```bash
export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH
node scripts/work-os-ledger.mjs create --parent 54d413a3-820b-4e82-9e60-c2acf3e3a440 --json '{"tasks":[{"name":"Implement desktop companion optimizations (8 findings)","subtasks":["Split avatar/main entries","Lazy Lottie player","Lazy secondary views","Visibility-aware pulse clock","Avatar membership cache","Thinking timer via ref","Rust release profile","Media assets"],"idempotency_key":"companion-optimization-impl-2026-12-04"}]}'
```

- [ ] **Step 3: Record baseline bundle sizes**

```bash
cd desktop/work-os-companion
S=/tmp/claude-1000/companion-opt; mkdir -p $S
npx vite build --outDir $S/dist-before --emptyOutDir 2>&1 | grep -E "\.(js|css) " > $S/sizes-before.txt
tail -5 $S/sizes-before.txt
```
Expected: `main-*.js ≈ 1,280 kB`, `main-*.css ≈ 663 kB`.

- [ ] **Step 4: Capture baseline avatar and main-window screenshots**

Create `$S/shots.cjs` (scratch, not committed):

```js
// usage: node shots.cjs <baseUrl> <outDir>
const { chromium } = require("playwright");
const fs = require("node:fs");
const [base, out] = process.argv.slice(2);
const avatarFixtures = ["recorded-completion", "multi-select-scroll", "shift-progress", "observed-working",
  "snooze-reminder", "recap", "recap-reading", "recap-reading-done", "recap-live", "recap-no-voice", "recap-reading-retry"];
const mainPreviews = ["preview-today", "preview-tasks", "preview-eod", "preview-insights", "preview-chat", "preview-settings-workspace", "preview-connect"];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const shoot = async (name, url, viewport) => {
    const page = await browser.newPage({ viewport });
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + url); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${name}.png`, animations: "disabled" });
    if (errors.length) console.log("PAGEERROR", name, errors);
    await page.close();
  };
  for (const f of avatarFixtures) await shoot(`avatar-${f}`, `/?window=avatar&avatar-fixture=${f}`, { width: 540, height: 760 });
  await shoot("avatar-admin-view", "/?window=avatar&avatar-view=admin&avatar-fixture=recap", { width: 540, height: 760 });
  for (const p of mainPreviews) { await shoot(`main-${p}`, `/?${p}`, { width: 1280, height: 900 }); await shoot(`narrow-${p}`, `/?${p}`, { width: 720, height: 900 }); }
  await browser.close();
})();
```

Run against the dev server on the *unchanged* tree:

```bash
npx vite --port 1420 --strictPort &   # leave running
NODE_PATH=$(npm root -g):../../node_modules node $S/shots.cjs http://127.0.0.1:1420 $S/shots-before
```
Expected: ~27 PNGs and no `PAGEERROR` lines. Stop the server afterwards.

---

### Task 1: Separate entries for the main window and the floating companion (finding 1)

**Files:**
- Create: `src/entries/windowKind.ts`, `src/entries/appEntry.tsx`, `src/entries/avatarEntry.tsx`, `src/entries/entrySplit.test.ts`
- Modify: `src/main.tsx`, `vite.config.ts`, `src/companion-assets.test.ts:37-46`, `src/bootTrace.test.ts:65-71`, `test/work-os-desktop-static.test.mts:149-150,562-580`

(All `src/` paths in this task are under `desktop/work-os-companion/`.)

**Interfaces:**
- Produces: `isAvatarWindow(search: string): boolean`; `mountApp(container: HTMLElement): void`; `mountAvatar(container: HTMLElement): void`.

- [ ] **Step 1: Write the failing guard test** — `src/entries/entrySplit.test.ts`

```ts
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isAvatarWindow } from "./windowKind";

const read = (name: string) => readFileSync(resolve(import.meta.dirname, name), "utf8");

describe("window entry split", () => {
  it("detects the floating companion window from the query string", () => {
    expect(isAvatarWindow("?window=avatar")).toBe(true);
    expect(isAvatarWindow("?window=avatar&avatar-fixture=recap")).toBe(true);
    expect(isAvatarWindow("?preview-chat")).toBe(false);
    expect(isAvatarWindow("")).toBe(false);
  });

  it("keeps the boot router free of static app imports and stylesheets", () => {
    const main = read("../main.tsx");
    expect(main).not.toMatch(/import\s+App\s+from/);
    expect(main).not.toMatch(/import\s+"\.\/.*\.css"/);
    expect(main).toContain('import("./entries/avatarEntry")');
    expect(main).toContain('import("./entries/appEntry")');
  });

  it("never pulls the main workspace into the floating companion", () => {
    const avatar = read("avatarEntry.tsx");
    expect(avatar).not.toMatch(/from "\.\.\/App"/);
    for (const css of ["workspace-shell.css", "workspace-surfaces.css", "dashboard.css", "settings-workspace.css", "legacy-surfaces.css"]) {
      expect(avatar).not.toContain(css);
    }
  });
});
```

- [ ] **Step 2: Run it — expect FAIL** (`Cannot find module './windowKind'`)

```bash
cd desktop/work-os-companion && npx vitest run src/entries/entrySplit.test.ts
```

- [ ] **Step 3: Create `src/entries/windowKind.ts`**

```ts
/** The floating companion is opened as `index.html?window=avatar` (tauri.conf,
 * dev fixtures, film scripts). Everything else is the main window. */
export function isAvatarWindow(search: string): boolean {
  return new URLSearchParams(search).get("window") === "avatar";
}
```

- [ ] **Step 4: Create `src/entries/appEntry.tsx`** — move from `main.tsx`, unchanged in order: every `import "./…css"` line (rewrite paths `./x` → `../x`), the `App` import (static), every DEV preview `lazy()` line, the `Root` ternary minus its avatar branch, `startWorkOsQueryPersistence`, `frameFromSearch`, and the render call. Shape:

```tsx
import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import App from "../App";
import ErrorBoundary from "../ErrorBoundary";
import { FirstLightSurface } from "../BootHandoff";
import { NotificationProvider } from "../NotificationFlyouts";
import { QueryClientProvider } from "@tanstack/react-query";
import { startWorkOsQueryPersistence, workOsQueryClient } from "../queryClient";
const OnboardingPreview = lazy(() => import("../OnboardingPreview"));
// …every other preview lazy() line from main.tsx, with "./X" → "../X"…
import "../styles/tokens-base.css";
import "../styles/legacy-surfaces.css";
import "../sessionGate.css";
import "../styles/workspace-shell.css";
import "../styles/workspace-surfaces.css";
import "../settings-workspace.css";
import "../styles/dashboard.css";
import "../sidebar.css";
import "../task-design-gallery.css";
import "../loading.css";
import "../onboarding-stage.css";
import "../onboarding-form.css";
import "../otto.css";
import "../signal-spirit.css";
import "../work-os-chat.css";
import "../chat/chat.css";
import "../avatar.css";
import "../accessibility.css";
import "../chat/conversation.css";
import "../chat/tool-surfaces.css";
import "../adminOtto/adminOtto.css";
import "../window-chrome.css";
import "../theme.css";
import "../theme-prompt.css";

export function mountApp(container: HTMLElement): void {
  const params = new URLSearchParams(window.location.search);
  const Root = import.meta.env.DEV && params.has("preview-connect") ? ConnectPreview
    // …the rest of the existing DEV preview ternary, unchanged…
    : App;
  startWorkOsQueryPersistence(workOsQueryClient);
  const frame = frameFromSearch(); // move the existing function verbatim into this file
  ReactDOM.createRoot(container).render(<React.StrictMode><QueryClientProvider client={workOsQueryClient}><NotificationProvider><ErrorBoundary><Suspense fallback={<FirstLightSurface stage="Opening Work OS" />}>{frame
    ? <div data-dev-frame={`${frame.width}x${frame.height}`} style={{ width: frame.width, height: frame.height, overflow: "hidden", margin: "12px auto", outline: "1px dashed rgba(140,140,140,.6)" }}><Root /></div>
    : <Root />}</Suspense></ErrorBoundary></NotificationProvider></QueryClientProvider></React.StrictMode>);
}
```

Keep `../avatar.css` here: the in-app mascot pet uses its selectors today. The main window's CSS bundle must be byte-for-byte the same rule set as before.

- [ ] **Step 5: Create `src/entries/avatarEntry.tsx`**

Start from the stylesheets that contain avatar/mascot/chat selectors, in the same relative order as `main.tsx` today (order is cascade-significant):

```tsx
import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import AvatarApp from "../AvatarApp";
import ErrorBoundary from "../ErrorBoundary";
import { NotificationProvider } from "../NotificationFlyouts";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import "../styles/tokens-base.css";
import "../loading.css";
import "../otto.css";
import "../signal-spirit.css";
import "../work-os-chat.css";
import "../chat/chat.css";
import "../avatar.css";
import "../accessibility.css";
import "../chat/conversation.css";
import "../chat/tool-surfaces.css";
import "../adminOtto/adminOtto.css";
import "../window-chrome.css";
import "../theme.css";
import "../theme-prompt.css";

export function mountAvatar(container: HTMLElement): void {
  ReactDOM.createRoot(container).render(<React.StrictMode><QueryClientProvider client={workOsQueryClient}><NotificationProvider><ErrorBoundary><Suspense fallback={null}><AvatarApp /></Suspense></ErrorBoundary></NotificationProvider></QueryClientProvider></React.StrictMode>);
}
```

(AvatarApp is now static *inside* the avatar chunk — no second hop.)

- [ ] **Step 6: Rewrite `src/main.tsx` as the router**

```tsx
import { applyBootTheme } from "./appearance";
import { diagnostics, installDiagnosticErrorHandlers } from "./diagnostics";
import { installBootTrace } from "./bootTrace";
import { isAvatarWindow } from "./entries/windowKind";

installDiagnosticErrorHandlers();
installBootTrace();
diagnostics.info("app.webview.start", "WebView booting", { search: window.location.search, origin: window.location.origin, userAgent: navigator.userAgent });

const avatar = isAvatarWindow(window.location.search);
if (avatar) {
  document.documentElement.classList.add("avatar-window");
  document.body.classList.add("avatar-window");
}
applyBootTheme();

const container = document.getElementById("root")!;
const mount = avatar
  ? import("./entries/avatarEntry").then(({ mountAvatar }) => mountAvatar(container))
  : import("./entries/appEntry").then(({ mountApp }) => mountApp(container));
mount.catch((error: unknown) => {
  diagnostics.error("app.entry.failed", "Window entry failed to load", { avatar, error: error instanceof Error ? error.message : String(error) });
  throw error;
});
```

- [ ] **Step 7: Group shared vendor code so the split does not fragment startup** — `vite.config.ts`, inside `build.rollupOptions`:

```ts
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/lucide-react/")) return "icons";
          if (/\/node_modules\/(react|react-dom|scheduler|@tanstack)\//.test(id)) return "vendor-react";
          if (id.includes("/node_modules/@tauri-apps/")) return "vendor-tauri";
          return undefined;
        },
      },
```

- [ ] **Step 8: Re-point the existing guards at the new homes**

- `src/companion-assets.test.ts:38` — read `src/entries/appEntry.tsx` instead of `src/main.tsx`, and change each expected string from `import "./styles/…"` / `import "./otto.css"` to `import "../styles/…"` / `import "../otto.css"`.
- `src/bootTrace.test.ts:65-71` — keep `installBootTrace()` in `main.tsx`; replace the `ReactDOM.createRoot` index check with `main.indexOf('import("./entries/')` and assert it is greater than the install index.
- `test/work-os-desktop-static.test.mts:149-150` — read `src/entries/appEntry.tsx`, expect `import "../onboarding-stage.css"` / `import "../onboarding-form.css"`.
- `test/work-os-desktop-static.test.mts:562-580` — `const main = read("src/entries/appEntry.tsx")`; change the `lazy(() => import("./TasksPreview"))` style regexes to `"\.\.\/TasksPreview"` etc.; keep `assert.doesNotMatch(read("src/main.tsx"), /import DebugWindow/)`.
- Then `grep -rn 'main.tsx' desktop/work-os-companion/src test | grep -v entrySplit` and fix any other assertion that now fails for the same reason (keep its intent).

- [ ] **Step 9: Run the focused tests — expect PASS**

```bash
cd desktop/work-os-companion
npx vitest run src/entries src/companion-assets.test.ts src/bootTrace.test.ts src/startupTimings.test.ts src/avatarFixture.test.ts
cd ../.. && node --import tsx --test test/work-os-desktop-static.test.mts test/work-os-startup-windows.test.mts test/work-os-companion-mascot.test.mts
```

- [ ] **Step 10: Build and compare sizes**

```bash
cd desktop/work-os-companion
npx vite build --outDir $S/dist-after --emptyOutDir 2>&1 | grep -E "\.(js|css) " > $S/sizes-after.txt
grep -E "avatarEntry|appEntry|icons|vendor|main-" $S/sizes-after.txt
```
Expected: an `avatarEntry-*.js` well under the old 1,280 kB main chunk and an `avatarEntry-*.css` well under 663 kB; `appEntry` JS+CSS plus the vendor chunks within a few kB of the old `main` total.

- [ ] **Step 11: Visual diff**

```bash
npx vite --port 1420 --strictPort &
NODE_PATH=$(npm root -g):../../node_modules node $S/shots.cjs http://127.0.0.1:1420 $S/shots-after
for f in $S/shots-before/*.png; do n=$(basename $f); ffmpeg -v info -i $f -i $S/shots-after/$n -lavfi "blend=all_mode=difference,blackframe=amount=99:threshold=4" -f null - 2>&1 | grep -q blackframe || echo "DIFF $n"; done
```
Expected: no `DIFF` lines, no `PAGEERROR`. If an avatar shot differs, open both PNGs, find the missing selector with `grep -rln "<class>" src/**/*.css`, add that stylesheet to `avatarEntry.tsx` in its original relative order, and re-run. Stop the server.

- [ ] **Step 12: Main-window startup is not slower** — open `http://127.0.0.1:1420/?preview-today` in Playwright before and after (dev server for both runs) and compare `performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd` plus the `boot:` marks recorded by `src/bootTrace.ts`; accept ≤ 20 ms regression. Record the numbers in the ledger subtask.

- [ ] **Step 13: Commit**

```bash
git add desktop/work-os-companion/src/main.tsx desktop/work-os-companion/src/entries desktop/work-os-companion/vite.config.ts desktop/work-os-companion/src/companion-assets.test.ts desktop/work-os-companion/src/bootTrace.test.ts test/work-os-desktop-static.test.mts
git commit -m "perf(companion): give the floating companion its own entry and styles"
```

---

### Task 2: Load the Lottie player only when the check animation plays (finding 4)

**Files:**
- Create: `src/CheckedMomentPlayer.tsx`
- Modify: `src/CheckedMoment.tsx`
- Test: `src/CheckedMoment.render.test.ts` (existing; must stay green), new assertion in `src/entries/entrySplit.test.ts`

**Interfaces:**
- Produces: `default export function CheckedMomentPlayer({ classes }: { classes: string })`; `CheckedMoment({ className })` keeps its signature.

- [ ] **Step 1: Add the failing guard** — append to `src/entries/entrySplit.test.ts`:

```ts
  it("keeps the Lottie player out of every eager chunk", () => {
    const moment = read("../CheckedMoment.tsx");
    expect(moment).not.toContain("@lottiefiles/");
    expect(moment).toContain('lazy(() => import("./CheckedMomentPlayer"))');
  });
```

- [ ] **Step 2: Run — expect FAIL**: `npx vitest run src/entries/entrySplit.test.ts`

- [ ] **Step 3: Create `src/CheckedMomentPlayer.tsx`** — move the player code verbatim:

```tsx
import { useEffect, useRef, useState } from "react";
import { DotLottieReact, setWasmUrl } from "@lottiefiles/dotlottie-react";
import type { DotLottie } from "@lottiefiles/dotlottie-web";

/** The player resolves its wasm from a CDN by default; this app must work
 * offline, so the player serves the bundled copy. `public/dotlottie-player.wasm`
 * is the renderer from @lottiefiles/dotlottie-web 0.80.0 — refresh both
 * together when the package updates. Set once, before any player mounts. */
setWasmUrl("/dotlottie-player.wasm");

function reducedMotionPreferred(): boolean {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The source animation fades its check out over the final frames, so its
 * literal last frame is empty. The confirmation holds the fully drawn check. */
const HOLD_FRAME = 50;

export default function CheckedMomentPlayer({ classes }: { classes: string }) {
  const [complete, setComplete] = useState(false);
  const [reduced, setReduced] = useState(false);
  const bound = useRef<DotLottie | null>(null);
  useEffect(() => { setReduced(reducedMotionPreferred()); }, []);

  const holdLastFrame = (instance: DotLottie) => {
    instance.setFrame(Math.min(HOLD_FRAME, Math.max(0, instance.totalFrames - 1)));
    setComplete(true);
  };

  return <span
    className={classes}
    data-lottie={complete ? "complete" : "playing"}
    data-reduced-motion={reduced ? "true" : "false"}
    aria-hidden="true"
  >
    <DotLottieReact
      className="checked-moment-canvas"
      src="/checked.lottie"
      autoplay={!reducedMotionPreferred()}
      loop={false}
      dotLottieRefCallback={(instance: DotLottie | null) => {
        if (!instance || bound.current === instance) return;
        bound.current = instance;
        instance.addEventListener("load", () => { if (reducedMotionPreferred()) holdLastFrame(instance); });
        instance.addEventListener("complete", () => holdLastFrame(instance));
      }}
    />
  </span>;
}
```

(`autoplay` reads the media query directly so the first render is correct without waiting for the `reduced` effect — same outcome as today, where the player only mounted after that effect ran.)

- [ ] **Step 4: Replace `src/CheckedMoment.tsx`**

```tsx
import { lazy, Suspense, useEffect, useState } from "react";
import "./checked-moment.css";

const CheckedMomentPlayer = lazy(() => import("./CheckedMomentPlayer"));

/**
 * The submission confirmation animation. It plays exactly once and stops on
 * the last frame — it never loops. Under reduced motion the final frame is
 * rendered statically, and the decorative art stays hidden from assistive
 * technology; the confirmation copy carries the meaning. The player and its
 * wasm load only when a confirmation actually mounts.
 */
export function CheckedMoment({ className }: { className?: string }) {
  // Client-side only: static renders and unit tests keep plain markup.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const classes = ["checked-moment", className].filter(Boolean).join(" ");
  const pending = <span className={`${classes} is-pending`} data-lottie="pending" aria-hidden="true" />;
  if (!mounted) return pending;
  return <Suspense fallback={pending}><CheckedMomentPlayer classes={classes} /></Suspense>;
}
```

- [ ] **Step 5: Run — expect PASS**

```bash
npx vitest run src/entries/entrySplit.test.ts src/CheckedMoment.render.test.ts
npx vite build --outDir $S/dist-after --emptyOutDir 2>&1 | grep -E "CheckedMomentPlayer|appEntry"
```
Expected: a separate `CheckedMomentPlayer-*.js` chunk; `appEntry` JS shrinks by that amount.

- [ ] **Step 6: Visual/behaviour check** — dev server, `/?preview-eod`, submit through to the receipt; confirm the check animates once and holds; repeat with Playwright `reducedMotion: "reduce"` and confirm the static final frame (`data-lottie="complete"`).

- [ ] **Step 7: Commit**

```bash
git add desktop/work-os-companion/src/CheckedMoment.tsx desktop/work-os-companion/src/CheckedMomentPlayer.tsx desktop/work-os-companion/src/entries/entrySplit.test.ts
git commit -m "perf(companion): load the check animation player on demand"
```

---

### Task 3: Load Insights, Review, and Evidence views on demand (finding 5, part 1)

**Files:**
- Modify: `src/App.tsx` — the static imports of `PersonalInsights` (`./InsightsView`), `EodReviewView`, `EvidenceView`, and their render sites (`view === "review"`, `view === "insights"`, `view === "evidence"`). Locate by content; line numbers drift.
- Test: append to `src/entries/entrySplit.test.ts`

**Interfaces:**
- Consumes: `InsightsSkeleton` and `TaskListSkeleton` from `src/LoadingUi.tsx` (both exist; App.tsx does not import them yet — add `import { InsightsSkeleton, TaskListSkeleton } from "./LoadingUi";`, merging with any existing `./LoadingUi` import). `PersonalInsights` (named export, `src/InsightsView.tsx`), `EodReviewView` (`src/app/views/EodReviewView.tsx`), `EvidenceView` (`src/app/views/EvidenceView.tsx`).

- [ ] **Step 1: Failing guard** — append:

```ts
  it("loads secondary workspace views on demand", () => {
    const app = read("../App.tsx");
    expect(app).toMatch(/const PersonalInsights = lazy\(\(\) => import\("\.\/InsightsView"\)/);
    expect(app).toMatch(/const EodReviewView = lazy\(\(\) => import\("\.\/app\/views\/EodReviewView"\)/);
    expect(app).toMatch(/const EvidenceView = lazy\(\(\) => import\("\.\/app\/views\/EvidenceView"\)/);
  });
```

Run `npx vitest run src/entries/entrySplit.test.ts` — expect FAIL.

- [ ] **Step 2: Swap the three static imports in `App.tsx`** (next to the existing `AdminWorkspace` lazy at `:87`):

```tsx
const PersonalInsights = lazy(() => import("./InsightsView").then((module) => ({ default: module.PersonalInsights })));
const EodReviewView = lazy(() => import("./app/views/EodReviewView").then((module) => ({ default: module.EodReviewView })));
const EvidenceView = lazy(() => import("./app/views/EvidenceView").then((module) => ({ default: module.EvidenceView })));
```
and delete the three matching static `import { … } from "./InsightsView" | "./app/views/EodReviewView" | "./app/views/EvidenceView"` lines.

- [ ] **Step 3: Wrap each render site in a local boundary** so the shell never blanks:

```tsx
      {view === "review" && <Suspense fallback={<TaskListSkeleton />}><EodReviewView
        /* …existing props unchanged… */
      /></Suspense>}
      {view === "insights" && <Suspense fallback={<InsightsSkeleton />}><PersonalInsights /* …existing props unchanged… */ /></Suspense>}
      {view === "evidence" && <Suspense fallback={<TaskListSkeleton />}><EvidenceView visibleDay={visibleDay} /></Suspense>}
```

- [ ] **Step 4: Warm the chunks after the workspace is ready** — directly after the existing `useEffect(() => { markBootPhase(bootPhase); … }, …)` that follows `const bootPhase = …` (no early return precedes it), add one idle prefetch so the first click is instant:

```tsx
  useEffect(() => {
    if (bootPhase !== "boot:workspace_ready") return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1_500));
    idle(() => { void import("./InsightsView"); void import("./app/views/EodReviewView"); void import("./app/views/EvidenceView"); });
  }, [bootPhase]);
```

- [ ] **Step 5: Run — expect PASS**

```bash
npx vitest run src/entries/entrySplit.test.ts src/visualizations.test.ts src/AppSourceGuards.test.ts src/bootTrace.test.ts
cd ../.. && node --import tsx --test test/work-os-desktop-static.test.mts && cd desktop/work-os-companion
```
If a source guard reads `EodReviewView`/`PersonalInsights` usage from `App.tsx`, update its regex to allow the `<Suspense …>` wrapper; keep the intent.

- [ ] **Step 6: Visual check** — re-run `shots.cjs` to `$S/shots-after` and diff (Task 1 Step 11). Additionally in the dev server click Day → Insights → Review → Evidence with network throttled to "Slow 3G" in Playwright and confirm the skeleton appears in place (no blank shell, no layout jump in the sidebar).

- [ ] **Step 7: Commit**

```bash
git add desktop/work-os-companion/src/App.tsx desktop/work-os-companion/src/entries/entrySplit.test.ts
git commit -m "perf(companion): load insights, review, and evidence views on demand"
```

---

### Task 4: Stop the hidden main window re-rendering every 30 s (findings 3 and 5, part 2)

The throttling flags stay (voice needs them). Instead, the UI-only pulse clock pauses while the main window is hidden and refreshes the moment it is shown. `clockIn` stops depending on that clock.

**Files:**
- Create: `src/app/hooks/visibleTicker.ts`, `src/app/hooks/visibleTicker.test.ts`
- Modify: `src/App.tsx` — `const [pulseNow, setPulseNow] = useState(() => new Date());`, the effect containing `window.setInterval(() => setPulseNow(new Date()), 30_000)`, and `const now = pulseNow.getTime();` inside `function clockIn()` (≈ lines 574, 3052, 4787 on 41cffbe5).

**Interfaces:**
- Produces: `startVisibleTicker(deps: VisibleTickerDeps): () => void`; `useVisibleNow(intervalMs: number): Date`.

- [ ] **Step 1: Failing test** — `src/app/hooks/visibleTicker.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { startVisibleTicker } from "./visibleTicker";

function harness(hidden: boolean) {
  const state = { hidden, ticks: 0, timers: new Map<number, () => void>(), next: 1, listener: null as null | (() => void) };
  const stop = startVisibleTicker({
    intervalMs: 30_000,
    isHidden: () => state.hidden,
    onTick: () => { state.ticks += 1; },
    setInterval: (fn) => { const id = state.next++; state.timers.set(id, fn); return id; },
    clearInterval: (id) => { state.timers.delete(id); },
    onVisibilityChange: (fn) => { state.listener = fn; return () => { state.listener = null; }; },
  });
  return { state, stop };
}

describe("startVisibleTicker", () => {
  it("ticks immediately and schedules while visible", () => {
    const { state } = harness(false);
    expect(state.ticks).toBe(1);
    expect(state.timers.size).toBe(1);
  });

  it("does not schedule while hidden", () => {
    const { state } = harness(true);
    expect(state.ticks).toBe(0);
    expect(state.timers.size).toBe(0);
  });

  it("pauses on hide and refreshes on show", () => {
    const { state } = harness(false);
    state.hidden = true; state.listener!();
    expect(state.timers.size).toBe(0);
    state.hidden = false; state.listener!();
    expect(state.ticks).toBe(2);
    expect(state.timers.size).toBe(1);
  });

  it("never stacks two intervals on repeated show events", () => {
    const { state } = harness(false);
    state.listener!(); state.listener!();
    expect(state.timers.size).toBe(1);
  });

  it("cleans up timer and listener", () => {
    const { state, stop } = harness(false);
    stop();
    expect(state.timers.size).toBe(0);
    expect(state.listener).toBeNull();
  });
});
```

Run `npx vitest run src/app/hooks/visibleTicker.test.ts` — expect FAIL (module not found).

- [ ] **Step 2: Implement `src/app/hooks/visibleTicker.ts`**

```ts
import { useEffect, useState } from "react";

export type VisibleTickerDeps = {
  intervalMs: number;
  isHidden: () => boolean;
  onTick: () => void;
  setInterval: (fn: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
  onVisibilityChange: (fn: () => void) => () => void;
};

/** A UI clock that only runs while its window is visible. The main window keeps
 * background-timer throttling disabled for voice, so a hidden window would
 * otherwise re-render every interval for nobody. Showing it refreshes at once. */
export function startVisibleTicker(deps: VisibleTickerDeps): () => void {
  let timer: number | null = null;
  const stop = () => { if (timer !== null) { deps.clearInterval(timer); timer = null; } };
  const sync = () => {
    if (deps.isHidden()) { stop(); return; }
    deps.onTick();
    if (timer === null) timer = deps.setInterval(deps.onTick, deps.intervalMs);
  };
  sync();
  const unsubscribe = deps.onVisibilityChange(sync);
  return () => { stop(); unsubscribe(); };
}

export function useVisibleNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => startVisibleTicker({
    intervalMs,
    isHidden: () => document.visibilityState === "hidden",
    onTick: () => setNow(new Date()),
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (id) => window.clearInterval(id),
    onVisibilityChange: (fn) => { document.addEventListener("visibilitychange", fn); return () => document.removeEventListener("visibilitychange", fn); },
  }), [intervalMs]);
  return now;
}
```

- [ ] **Step 3: Run — expect PASS**: `npx vitest run src/app/hooks/visibleTicker.test.ts`

- [ ] **Step 4: Use it in `App.tsx`**
  - Replace `const [pulseNow, setPulseNow] = useState(() => new Date());`  with `const pulseNow = useVisibleNow(30_000);` and add `import { useVisibleNow } from "./app/hooks/visibleTicker";`.
  - Delete the whole `useEffect` containing `window.setInterval(() => setPulseNow(new Date()), 30_000)`.
  - `grep -n "setPulseNow" src/App.tsx` must return nothing; if another caller exists, keep `useState` + feed it from `startVisibleTicker` instead of deleting the setter.
  - In `function clockIn()` change `const now = pulseNow.getTime();` to `const now = Date.now();` — the late/exception decision must use the real time, not a display clock.

- [ ] **Step 5: Verify**

```bash
npx vitest run src/app/hooks src/AppSourceGuards.test.ts src/dashboardModel.test.ts
npx tsc --noEmit -p .
```
Then dev server `/?preview-today`: in Playwright, emulate hide/show by `page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); })`, advance with `page.clock` 120 s, show again, and assert the shift pulse text updates immediately on show.

- [ ] **Step 6: Commit**

```bash
git add desktop/work-os-companion/src/app/hooks/visibleTicker.ts desktop/work-os-companion/src/app/hooks/visibleTicker.test.ts desktop/work-os-companion/src/App.tsx
git commit -m "perf(companion): pause the workspace clock while the window is hidden"
```

---

### Task 5: Cache the floating companion's membership gate (finding 6)

**Files:**
- Create: `src/avatarMembership.ts`, `src/avatarMembership.test.ts`
- Modify: `src/AvatarApp.tsx` — the `apiRequest<AvatarMembership>("/api/work-os/session")` read (≈1332) and `daySessionRevision.current += 1;` (≈1633)

**Interfaces:**
- Produces: `createMembershipCache<T>(ttlMs: number, now?: () => number): { get(fetcher: () => Promise<T>): Promise<T>; clear(): void }`; `AVATAR_MEMBERSHIP_TTL_MS = 5 * 60_000`.

- [ ] **Step 1: Failing test** — `src/avatarMembership.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { createMembershipCache } from "./avatarMembership";

describe("createMembershipCache", () => {
  it("reuses a fresh value and refetches after the TTL", async () => {
    let t = 0; let calls = 0;
    const cache = createMembershipCache<number>(1_000, () => t);
    const fetcher = async () => ++calls;
    expect(await cache.get(fetcher)).toBe(1);
    t = 999; expect(await cache.get(fetcher)).toBe(1);
    t = 1_000; expect(await cache.get(fetcher)).toBe(2);
  });

  it("does not cache failures", async () => {
    const cache = createMembershipCache<number>(1_000, () => 0);
    await expect(cache.get(async () => { throw new Error("401"); })).rejects.toThrow("401");
    expect(await cache.get(async () => 7)).toBe(7);
  });

  it("drops a value that resolves after clear (account switch)", async () => {
    const cache = createMembershipCache<string>(1_000, () => 0);
    let release!: (v: string) => void;
    const pending = cache.get(() => new Promise((r) => { release = r; }));
    cache.clear();
    release("old-account");
    expect(await pending).toBe("old-account");
    expect(await cache.get(async () => "new-account")).toBe("new-account");
  });
});
```

Run `npx vitest run src/avatarMembership.test.ts` — expect FAIL.

- [ ] **Step 2: Implement `src/avatarMembership.ts`**

```ts
/** The floating companion re-checks its membership (the administration gate)
 * before personal reads. Membership changes rarely, so one read serves a few
 * minutes; sign-out/account change clears it, and failures are never cached. */
export const AVATAR_MEMBERSHIP_TTL_MS = 5 * 60_000;

export function createMembershipCache<T>(ttlMs: number, now: () => number = Date.now) {
  let entry: { value: T; at: number } | null = null;
  let generation = 0;
  return {
    async get(fetcher: () => Promise<T>): Promise<T> {
      if (entry && now() - entry.at < ttlMs) return entry.value;
      const started = generation;
      const value = await fetcher();
      if (started === generation) entry = { value, at: now() };
      return value;
    },
    clear(): void { generation += 1; entry = null; },
  };
}
```

- [ ] **Step 3: Run — expect PASS**

- [ ] **Step 4: Wire into `AvatarApp.tsx`**
  - Add `import { AVATAR_MEMBERSHIP_TTL_MS, createMembershipCache } from "./avatarMembership";`.
  - Inside the component, beside the other refs: `const membershipCache = useRef(createMembershipCache<AvatarMembership>(AVATAR_MEMBERSHIP_TTL_MS)).current;`
  - Replace the membership read try/catch:

```tsx
      try {
        membership = await membershipCache.get(() => apiRequest<AvatarMembership>("/api/work-os/session"));
      } catch (value) {
        // This membership read is only the administration gate; /me/day is
        // authorized by the same session cookie. A failed gate must not mark an
        // employee's today stale — the gate retries on the next poll.
        if (value instanceof ApiRequestError && value.status === 401) { membershipCache.clear(); throw value; }
      }
```
  - Directly after `daySessionRevision.current += 1;`, add `membershipCache.clear();`.
  - If `loadDay`'s `useCallback` dependency array is exhaustive-lint-checked, `membershipCache` is a stable ref value; add it to the array.

- [ ] **Step 5: Verify**

```bash
npx vitest run src/avatarMembership.test.ts src/avatarLogic.test.ts src/avatarDay.test.ts src/avatarFixture.test.ts
npx tsc --noEmit -p .
```
Then with the dev server and a token-less fixture `/?window=avatar&token=<dev token>` (or Playwright route stubs): count `/api/work-os/session` requests over 3 minutes with `page.clock` — expect 1 instead of 4; trigger sign-out and confirm the next `loadDay` reads session again.

- [ ] **Step 6: Commit**

```bash
git add desktop/work-os-companion/src/avatarMembership.ts desktop/work-os-companion/src/avatarMembership.test.ts desktop/work-os-companion/src/AvatarApp.tsx
git commit -m "perf(companion): reuse the floating companion's membership check"
```

---

### Task 6: Paint the thinking timer without re-rendering (finding 7)

Keeps the 0.1 s readout (a deliberate design choice) but updates the text node directly instead of re-rendering the trace 10×/s.

**Files:**
- Modify: `src/AvatarThinking.tsx:42,58-63,92-96`
- Test: `src/AvatarThinking.test.ts` (existing) + new case

- [ ] **Step 1: Failing test** — append to `src/AvatarThinking.test.ts`:

```ts
it("paints the live elapsed readout without React state ticks", () => {
  const source = readFileSync(resolve(import.meta.dirname, "AvatarThinking.tsx"), "utf8");
  expect(source).not.toMatch(/setElapsed\(/);
  expect(source).toMatch(/elapsedRef\.current\.textContent = formatElapsed/);
});
```
(Add `readFileSync`/`resolve` imports if the file lacks them.) Run — expect FAIL.

- [ ] **Step 2: Implement**
  - Replace `const [elapsed, setElapsed] = useState(0);` with `const elapsedRef = useRef<HTMLSpanElement>(null);` (add `useRef` to the React import).
  - Replace the effect:

```tsx
  // 100ms ticks keep the 0.1s readout honest. The text node is painted
  // directly so a tick never re-renders the trace; the timer is aria-hidden so
  // screen readers announce the status once, not every tick.
  useEffect(() => {
    if (!working) return;
    const paint = () => { if (elapsedRef.current) elapsedRef.current.textContent = formatElapsed(Date.now() - startedAt); };
    paint();
    const timer = setInterval(paint, 100);
    return () => clearInterval(timer);
  }, [working, startedAt]);
```
  - Render:

```tsx
        {working && (
          <span ref={elapsedRef} className="avatar-thinking-elapsed" aria-hidden="true">
            {formatElapsed(Math.max(0, Date.now() - startedAt))}
          </span>
        )}
```

- [ ] **Step 3: Run — expect PASS**: `npx vitest run src/AvatarThinking.test.ts src/chatComponents.render.test.ts`

- [ ] **Step 4: Visual check** — avatar fixture that shows a working trace (`multi-select-scroll` or the chat preview's thinking state): record a 3-second Playwright video and confirm the readout counts in 0.1 s steps; React DevTools Profiler (dev) shows no `AvatarThinking` commits during the count.

- [ ] **Step 5: Commit**

```bash
git add desktop/work-os-companion/src/AvatarThinking.tsx desktop/work-os-companion/src/AvatarThinking.test.ts
git commit -m "perf(companion): paint the thinking timer without re-rendering"
```

---

### Task 7: Release profile for the native app (finding 2)

`panic = "abort"` is deliberately **not** used: today a panicking Tauri command is contained by its task and the app keeps running; abort would turn that into a full crash. Symbol names stay so `rust.panic` diagnostics keep readable backtraces.

**Files:**
- Modify: `src-tauri/Cargo.toml` (after the existing `[profile.dev.package.scrypt]` block)
- Test: `test/work-os-desktop-static.test.mts` (new assertion)

- [ ] **Step 1: Failing guard** — append to `test/work-os-desktop-static.test.mts`:

```ts
const cargoToml = read("src-tauri/Cargo.toml");
const releaseProfile = cargoToml.slice(cargoToml.indexOf("[profile.release]"));
assert.match(releaseProfile, /^lto = true$/m);
assert.match(releaseProfile, /^codegen-units = 1$/m);
assert.match(releaseProfile, /^strip = "debuginfo"$/m);
assert.doesNotMatch(releaseProfile, /panic = "abort"/, "a panicking command must not take the whole companion down");
```
Run `node --import tsx --test test/work-os-desktop-static.test.mts` — expect FAIL.

- [ ] **Step 2: Add the profile**

```toml
# Smaller, faster release binaries. Unwinding stays on so one panicking
# command cannot crash the companion; symbol names stay for panic diagnostics.
[profile.release]
lto = true
codegen-units = 1
strip = "debuginfo"
```

- [ ] **Step 3: Verify**

```bash
node --import tsx --test test/work-os-desktop-static.test.mts
cd desktop/work-os-companion/src-tauri && cargo check --release 2>&1 | tail -3
```
`cargo check` needs the GTK/WebKit dev libraries on Linux (`pkg-config webkit2gtk-4.1` is currently missing). If they are absent, ask the operator before installing (`sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev`); otherwise verification moves to CI: the next Nightly packaging run must succeed within its 60-minute job timeout, and the `.msi`/`.exe` size is compared with the published 0.5.53 installers. Record which evidence was used.

- [ ] **Step 4: Commit**

```bash
git add desktop/work-os-companion/src-tauri/Cargo.toml test/work-os-desktop-static.test.mts
git commit -m "perf(companion): optimize the native release build"
```

---

### Task 8: Smaller shipped media (finding 8)

**Files:**
- Convert: `public/guides/*.jpg` → `public/guides/*.webp`
- Modify: `src/guideFilms.ts` (poster paths)
- Possibly remove: `public/work-os-companion.png`; modify `src/companion-assets.test.ts:18`
- Possibly re-encode: `public/guides/*.mp4`

- [ ] **Step 1: Confirm the 724 kB mascot PNG is unused at runtime**

```bash
cd desktop/work-os-companion
grep -rn "work-os-companion\.png" src src-tauri/src src-tauri/*.json index.html debug.html ../../scripts | grep -v "\.test\."
```
Expected (as of 2026-12-04): no output (the only references are `src/companion-assets.test.ts:18`, an alpha check, and `test/work-os-companion-mascot.test.mts:124`, a "don't hardcode" guard). **Decision point for the operator at plan review:** remove it (then delete the `companion-assets.test.ts:18` assertion; the mascot guard stays valid) or keep it as a source asset (then move it out of `public/` to `design/` so it is not bundled). Do whichever was approved.

- [ ] **Step 2: Posters to WebP**

```bash
for f in public/guides/*.jpg; do cwebp -quiet -q 82 "$f" -o "${f%.jpg}.webp"; done
du -ch public/guides/*.jpg | tail -1; du -ch public/guides/*.webp | tail -1
sed -i 's/poster: "guides\/\([^"]*\)\.jpg"/poster: "guides\/\1.webp"/' src/guideFilms.ts
grep -c '\.webp"' src/guideFilms.ts; grep -c '\.jpg"' src/guideFilms.ts
git rm -q public/guides/*.jpg
grep -rn "guides/.*\.jpg" src ../../test ../../scripts | grep -v node_modules
```
Expected: WebP total well under the 1.2 MB JPG total; `.jpg"` count 0; the last grep empty (fix any test/script hit to `.webp`).

- [ ] **Step 3: Trial video re-encode (accept only if it pays and stays legible)**

```bash
mkdir -p $S/guides-trial
for f in public/guides/*.mp4; do ffmpeg -v error -y -i "$f" -c:v libx264 -preset veryslow -crf 26 -tune animation -pix_fmt yuv420p -movflags +faststart -an "$S/guides-trial/$(basename $f)"; done
du -ch public/guides/*.mp4 | tail -1; du -ch $S/guides-trial/*.mp4 | tail -1
for f in public/guides/*.mp4; do ffmpeg -v info -i "$f" -i "$S/guides-trial/$(basename $f)" -lavfi ssim -f null - 2>&1 | grep -o "All:[0-9.]*" | sed "s|^|$(basename $f) |"; done
```
Accept only if total size drops ≥ 25 % **and** every clip's SSIM ≥ 0.97 **and** a manual look at three text-heavy clips (`admin_people-1`, `tasks-2`, `review-2`) in the guide UI shows readable text. Then copy the trial files over `public/guides/`. Otherwise discard the trial and note "videos already efficient" in the ledger. `preload="auto"` in `GuideFilm.tsx:88` stays (documented flakiness fix).

- [ ] **Step 4: Verify**

```bash
npx vitest run src/companion-assets.test.ts src/guides.test.ts src/guideState.test.ts src/PageGuide.render.test.ts src/pageGuideStyles.test.ts
cd ../.. && node --import tsx --test test/work-os-companion-mascot.test.mts && cd desktop/work-os-companion
```
Dev server: open a page guide (`/?preview-today`, guide button) in main width and 720 px; confirm posters render before play and films play.

- [ ] **Step 5: Commit**

```bash
git add -A desktop/work-os-companion/public desktop/work-os-companion/src/guideFilms.ts desktop/work-os-companion/src/companion-assets.test.ts
git commit -m "perf(companion): ship smaller guide posters and drop unused art"
```

---

### Task 9: Batch verification, release bookkeeping, review, PR

- [ ] **Step 1: Record the outcome**
  - `desktop/work-os-companion/CHANGELOG.md` → under `## Unreleased`: "The floating companion now starts lighter and uses less memory, rarely used screens load when you open them, and the installer is smaller."
  - Append one record to `desktop/work-os-companion/release-queue.json` (stable id `companion-optimization-2026-12`, summary as above, verification = the test/build/diff evidence from Tasks 1–8, no `macosSpecific`).
  - `npm run companion:release:status` — if this is the fifth pending outcome, follow the Nightly preparation in `docs/companion-release-policy.md`; otherwise no version change.

- [ ] **Step 2: Full gates**

```bash
cd /home/maigreeks/projects/.worktrees/companion-optimization
export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH
(cd desktop/work-os-companion && npx vitest run && npm run build)
npm run work-os:typecheck
npx eslint $(git diff --name-only origin/main -- '*.ts' '*.tsx' '*.mts')
npm run work-os:test        # ~13 min
```
All must pass; paste failures verbatim if any.

- [ ] **Step 3: Final measurements** — rebuild to `$S/dist-final`; write before/after table (avatar JS/CSS, main JS/CSS, Lottie chunk, guides MB) into the ledger task description and the PR body.

- [ ] **Step 4: TestSprite** — run the existing **Work OS Companion** frontend plans (project `e8fa6d35-586c-47a7-a69c-13e6b8552a0b`) with `/home/zahemen/.nvm/versions/node/v24.20.0/bin` on PATH, per the `testsprite-verify` skill.

- [ ] **Step 5: CodeRabbit once**

```bash
/home/zahemen/.local/bin/coderabbit review --agent --base-commit $(git merge-base HEAD origin/main)
```
Fix every still-valid finding; re-run only if a fix materially changes a reviewed surface.

- [ ] **Step 6: Push and open the PR** (only after operator go-ahead), body ends with the Claude Code attribution line; bind it with the ccd_pr tools.

- [ ] **Step 7: Installed-build check after the next Nightly** — on Windows, read `app-info.json` under `/mnt/c/Users/<user>/AppData/Local/com.wrazy.workos.pilot/` to confirm the build, then check `logs/diagnostics/` for `app.entry.failed` (must be absent) and that the floating companion and main window both reached `boot:` ready phases.

---

## Self-review

- **Coverage:** finding 1 → Task 1; 2 → Task 7; 3 → Task 4 (flags kept, guarded; hidden-window clock paused); 4 → Task 2; 5 → Tasks 3 + 4; 6 → Task 5; 7 → Task 6; 8 → Task 8.
- **Deliberately not done:** removing the background-throttling flags (voice requirement, test-guarded); lazy-loading App inside React (rejected in `docs/performance-implementation.md` §G); `panic = "abort"` (resilience); changing `GuideFilm` preload (documented fix).
- **Open decision for the operator:** remove vs relocate `public/work-os-companion.png` (Task 8 Step 1). Linux WebKit dev libraries for local `cargo check` (Task 7 Step 3) need operator approval to install.
