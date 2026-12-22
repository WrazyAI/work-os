# Work OS Daylight Production Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/work-os` landing page with the approved Daylight interactive product website, fully responsive, accessible, motion-safe, and verified.

**Architecture:** A server-rendered Next.js 16 landing shell (`LandingPage`) wraps a shared motion context and focused client islands: `DaylightHero` (time scene + Otto), `DaylightDemo` (chapters 02–04 with shared local sample state), `DaylightTour` (real Paper Trail screenshots), and `DaylightFilms` (tutorial films). GSAP is dynamically imported from `landing-motion.ts` for subtle entrances, reveals and scroll-linked accents. All illustrations are original inline SVG; Otto uses the configured `studio-otto.svg` rig with site-only acting. No new runtime dependencies.

**Tech Stack:** Next.js 16.4.6 App Router, React 19, TypeScript, CSS Modules, GSAP 3.14.2, node:test, Playwright/browse.

**Spec:** `docs/superpowers/specs/2026-12-22-work-os-daylight-production-design.md`

## Global Constraints

- Preserve `/work-os`, `/work-os/downloads`, `/work-os/tutorials`, `/work-os/workspace`, `/privacy`, `/terms`; do not modify downloads/tutorials routes, auth, workspace, desktop, release metadata or unrelated routes.
- Self-hosted fonts only; no new dependencies; no external image/font requests.
- No prototype switcher or prototype HTML in production; all demo data local and visibly sample; nothing auto-submits or silently approves.
- All content visible without JS/animation; respect reduced motion and pause; no scroll hijack; suspend offscreen/hidden idle work.
- Node: `export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH`; typecheck `npm run work-os:typecheck`; focused tests `node --import tsx --test test/<file>.test.mts`; full `npm run work-os:test` before merge.

## Review Focus

- Keyboard/touch users can operate time-of-day controls, task checkboxes, recap confirm/amend, report edit/preview/reset, tour arrows/dialog and tutorial chapters without focus traps or hidden state.
- Sample task/recap/report data stays consistent when tasks are toggled, context is edited, preview opens/closes and reset runs; report never includes unsent context or implies submission.
- Otto remains recognizable when the SVG rig fails, paused, reduced-motion, offscreen, or clicked rapidly; text remains visible when the motion chunk fails or arrives late.
- 1366×768 initial viewport shows hero headline, both CTAs, scene and time controls; 320/390/720/1024 layouts have no horizontal overflow or clipped controls; short laptop screens remain usable.
- Images/videos fail or load slowly without breaking layout or essential content; tutorial videos never autoplay and captions/chapters/lesson links stay functional.

---

### Task 1: Production assets, font and pure demo helpers

**Files:**
- Create: `public/fonts/InstrumentSerif-Italic.woff2`, `public/fonts/InstrumentSerif-OFL.txt`
- Create: `public/site/work-os/daylight/{my-day,tasks,task-details,eod-review,eod-report}.webp`
- Create: `src/modules/work-os/marketing/daylight-demo.ts`
- Test: `test/work-os-daylight.test.mts`

**Interfaces:**
- Produces: `SAMPLE_TASKS`, `SampleTask`, `buildRecapLines(tasks)`, `buildReportSummary(tasks, amendment)`, `buildReportNext(tasks)`, `DEFAULT_AMENDMENT`.

- [ ] Download the OFL Instrument Serif italic woff2 and license into `public/fonts/`; verify the woff2 is valid and small.
- [ ] Copy/convert the fresh Paper Trail screenshots into `public/site/work-os/daylight/` with `sharp` (my-day from the worktree offline fixture; tasks/task-details from `docs/verification/paper-tasks-2026-12-21/shots`; eod-review/eod-report from `docs/verification/paper-eod`). Verify each exists, is webp, and dimensions/aspects are sane.
- [ ] Write failing `test/work-os-daylight.test.mts` for pure demo helpers and static contracts (one h1, no fake metrics/testimonials, local assets exist, no prototype switcher, daylight copy, tutorial/workspace/download links).
- [ ] Run test; confirm RED (missing module/assets).
- [ ] Implement `daylight-demo.ts` with three sample tasks (first complete), recap line builder (completed tasks and next work), report summary builder (completed list + optional amendment + next step), next-step builder, and default amendment text `"Waiting for feedback on the cover."`.
- [ ] Run test; confirm GREEN.

### Task 2: Motion context, typography tokens, header/footer daylight treatment

**Files:**
- Modify: `src/modules/work-os/marketing/LandingMotion.tsx`
- Modify: `src/modules/work-os/marketing/landing-motion.ts`
- Modify: `src/modules/work-os/marketing/SiteChrome.tsx`
- Modify: `src/modules/work-os/marketing/site.module.css`
- Create/replace: `src/modules/work-os/marketing/landing.module.css`

- [ ] Update `LandingMotion` to expose `paused/reduced/toggle`, set `data-motion-paused`, keep server content visible, late-chunk guard, and provide `LandingMotionControl` with icon + label and accessible name ("Pause motion"/"Resume motion"/"Reduced motion is on").
- [ ] Rewrite `landing-motion.ts` with owned `gsap.context`, dynamic import, one-shot hero entrance, IntersectionObserver reveals, and restricted ScrollTrigger parallax/draw accents; no hidden default content; cleanup reverts all animations/triggers.
- [ ] Extend `SiteHeader` with `tone="daylight"` and optional nav items (landing adds Product tour anchor); keep default nav arrays/links unchanged for route tests. Ensure workspace CTA, skip link, focus styles, mobile layout, motion control slot.
- [ ] Extend `SiteFooter` with `tone="daylight"` carrying site nav, support/help, workspace, privacy, terms and Wrazy HQ links; keep existing tones on other pages.
- [ ] Define shared Daylight CSS tokens in `landing.module.css` (paper, sheet, ink, muted, lime, cobalt, orange, dusk, rules, focus, font faces for Inter + Instrument Serif Italic, mono).
- [ ] Run focused typecheck/static tests.

### Task 3: Hero landscape, alive Otto, time-of-day experience

**Files:**
- Create: `src/modules/work-os/marketing/DaylightOtto.tsx`, `daylight-otto.module.css`
- Create: `src/modules/work-os/marketing/DaylightLandscape.tsx`, `daylight-hero.module.css`
- Create: `src/modules/work-os/marketing/DaylightHero.tsx`
- Modify: `src/modules/work-os/marketing/LandingPage.tsx` (hero section integration)
- Create/modify tests: `test/work-os-daylight.test.mts`

**Interfaces:**
- `DaylightOtto` props: `{ mood?: "morning" | "afternoon" | "evening"; interactive?: boolean; celebrateSignal?: number; className?: string; label?: string; }`
- `DaylightHero` renders section `id="top"` with single `<h1>A day with <em>Otto.</em></h1>`, copy, Get Work OS → `/work-os/downloads`, See inside → `#inside-work-os`, illustration print with time meta, caption, Morning/Afternoon/Evening buttons and accessible scrub range.

- [ ] Build rich layered SVG landscape: sky/paper grain, sun/moon with engraved rays, stars, clouds, birds, hatched mountains, fir forests, contour-line hills, foreground dark caption band; time-dependent CSS palette/positions/drift; unique patterns/IDs if reused.
- [ ] Build `DaylightOtto` using configured `studio-otto.svg` fetch cache from `Companion.tsx`: remove static attrs, wrap head/face, add success face, pointer gaze rAF (visible/fine-pointer/not paused/reduced/hidden), blink/idle CSS, mood/posture, click greeting + wave/celebration, `celebrateSignal`, static img fallback, IntersectionObserver + visibilitychange suspension.
- [ ] Build `DaylightHero` state machine `0/1/2` with buttons + range input (keyboard/touch), `aria-live` caption/time, pointer parallax CSS vars, offscreen/hidden ambient pause, coordinated transitions, click Otto greeting; ensure 1366×768 hero scene/CTA/controls visible; mobile composition first-class.
- [ ] Add static contract tests for hero controls, single h1, local links, no external URLs.
- [ ] Render and inspect in browser (desktop/mobile) after implementation.

### Task 4: Chapters 02–04 interactive day demo

**Files:**
- Create: `src/modules/work-os/marketing/DaylightDemo.tsx`, `daylight-demo.module.css`
- Modify: `src/modules/work-os/marketing/LandingPage.tsx` (include demo)
- Extend: `test/work-os-daylight.test.mts`

- [ ] Implement shared local state: tasks (first complete), recap decision (`suggested`/`confirmed`/`amended`), context draft/amendment, report summary dirty flag, reset.
- [ ] Chapter 02: stationery board with lime Up Next ticket (first open task, complete from ticket), cobalt focus card, printed ledger with native checkbox labels, tally/barcode details, Otto peek with celebrate on completion, reset/provenance note.
- [ ] Chapter 03: orange check-in memo on cream/cobalt editorial layout with floating Otto; suggested recap bullets from completed tasks; Confirm (`Looks right`) and amend textarea (`Add to recap`); clear status pill/live region; copy states Otto suggests/user decides.
- [ ] Chapter 04: deep ink/indigo desk with airmail-striped letter sheet, stamp, DRAFT, date, greeting, editable summary, completed list, context-from-you list, looking-ahead line, preview dialog (`<dialog>`) with close/Escape/focus restore, reset; explicit sample/local/no-send copy.
- [ ] Add tests for helper-driven report/recap consistency? Pure helpers tested in Task 1; static test for no submit endpoint/auto-send copy.
- [ ] Render and inspect chapter compositions at desktop/mobile; verify keyboard/touch flows.

### Task 5: Chapter 05 Product tour and Chapter 06 Film library

**Files:**
- Create: `src/modules/work-os/marketing/DaylightTour.tsx`, `daylight-tour.module.css`
- Create: `src/modules/work-os/marketing/DaylightFilms.tsx`, `daylight-films.module.css`
- Modify: `src/modules/work-os/marketing/LandingPage.tsx`
- Replace/update: `src/modules/work-os/marketing/ProductTheater.tsx` usage; delete or leave only if unused (remove old landing-only dead code when safe)
- Update tests: `test/work-os-welcome-page.test.mts`

- [ ] Build `DaylightTour` with 5 current Paper Trail slides using `next/image`, chapter buttons, prev/next, output, aria-live description, keyboard left/right, expand button, native dialog with scrollable full image and focus restore; cobalt/print stage; local paths only, no autoplay.
- [ ] Build `DaylightFilms` using `publishedTutorials()`, `formatTutorialDuration`, `formatChapterTime`, `seekTutorialChapter`; feature video with native controls, `preload="none"`, poster, captions track, no autoplay; chapter buttons for extended film with time update; all 11 lesson buttons select preview; open lesson link and browse library link; editorial paper layout.
- [ ] Update static tests to new Daylight contracts and asset paths; remove stale Good work/ProductTheater assertions.
- [ ] Render and inspect both chapters; verify video metadata/chapters/destinations and dialog keyboard behavior.

### Task 6: Closing, metadata, docs and browser verification

**Files:**
- Create: `src/modules/work-os/marketing/DaylightClosing.tsx` (+ closing styles within landing/dedicated module)
- Modify: `src/modules/work-os/marketing/LandingPage.tsx` (closing + footer)
- Modify: `src/app/work-os/(site)/layout.tsx`, `src/app/work-os/(site)/opengraph-image.tsx`
- Modify: `docs/design/areas/public-site.md`
- Add/replace: `test/work-os-daylight.browser.mjs` (update old Good Company browser test), maybe `test/work-os-daylight.test.mts`
- Update: `test/work-os-social-preview.test.mts` if metadata expectations change minimally
- Delete unused old landing-only files only if no consumers remain (`ProductTheater.tsx`, `Companion.tsx`, `companion.module.css`) after checking grep.

- [ ] Build closing dusk landscape (wide original SVG: moon, stars, hills/forest, Otto on ridge) with oversized "Take Otto with you." CTA, download/workspace links, Windows/macOS note, footer via `SiteFooter tone="daylight"`.
- [ ] Update landing layout metadata/OG to Daylight while preserving `Work OS by Wrazy` and route contracts; update OG image composition to cream/cobalt/ink/orange/italic Otto.
- [ ] Update `docs/design/areas/public-site.md` owning section: Daylight landing supersedes Good Company for `/work-os`; downloads/tutorials stay light; document palette, interaction, motion, accessibility, and approval boundaries.
- [ ] Rewrite browser verification script for Daylight: viewports 320×740, 390×844, 720×900, 1024×768, 1366×768, 1366×650, 1440×900, 1920×1080; no overflow, one h1, hero fit on short desktops, skip link contrast, time buttons/scrub, Otto click/pause/reduced/ready, task→recap→report→preview→reset consistency, tour keys/expand dialog/focus restore, tutorial selection/chapters/no autoplay, no console errors, static/no-JS content, failure probes (motion chunk, SVG asset), light sibling pages untouched.
- [ ] Run unit/static tests, typecheck, lint changed files, production build, full Work OS suite, browser test on local production preview; capture full-page desktop/mobile screenshots and short interaction recording; inspect iteratively and polish.

### Task 7: Review, documentation, commits and delivery

- [ ] Run CodeRabbit review if available; fix valid findings; re-run only if surface materially changed. Recheck TestSprite availability; if unavailable report exact limitation.
- [ ] Commit in meaningful milestones and push branch; open draft PR with summary and verification. Do not merge/deploy/release.
- [ ] Final verification evidence: local preview URL left running where possible, screenshots, recording, prototype comparison, verification results, remaining limitations, draft PR link.
