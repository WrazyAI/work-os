# Work OS Daylight landing and public subdomain verification — 2026-12-22

Branch: `codex/daylight-production` (base `origin/main` `3e6b62fb`).
Local production preview: <http://work-os.localhost:5370/> (public host rewrite; the app origin is simulated with `Host: app.wrazyhq.com` against the same server).

## What was built

The approved Daylight direction (prototype `codex/paper-product`, commit `e0a4c9e3`) is now the production Work OS public site at **https://work-os.wrazyhq.com/**. The Next route group keeps its `/work-os/(site)` files while the proxy rewrites the clean public paths:

- **Hero:** oversized `A day with Otto.` headline, self-hosted Instrument Serif italic accent, illustrated `FIG. 01 / MY DAY` print with Morning / Afternoon / Evening controls plus an accessible range scrubber, and coordinated palette, celestial, bird, cloud, landscape, caption and Otto transitions. Layered original SVG scenery includes engraved sun/moon, stars, clouds, birds, hatched mountains, fir forests, contour-line fields and foreground hill. Pointer parallax is fine-pointer only and suspends offscreen/in hidden tabs.
- **Otto:** the configured `studio-otto.svg` rig with site-only blink, gaze, idle weight, mood posture/colour, click greeting/celebration with the canonical success face, demo-task celebration, static configured fallback, pause and reduced-motion support.
- **Chapters 02–04:** one shared local sample day across a tactile planning desk (lime Up next ticket, cobalt focus card, printed ledger with native checkboxes and live task count), an orange check-in memo (suggested recap, Confirm / amend context), and a deep-indigo Paper Trail letter draft (airmail stripe, stamp, editable summary, completed tasks, employee context, next step, preview dialog). Nothing is sent or saved to a workspace.
- **Chapter 05:** cobalt print-stage product tour using five current Paper Trail captures (`my-day`, `tasks`, `task-details`, `eod-review`, `eod-report`) with chapter buttons, keyboard arrows, live descriptions, and an accessible native-dialog enlargement view with focus restoration.
- **Chapter 06:** editorial film library using `publishedTutorials()`, real tutorial videos with `preload="none"`, native controls, captions track, chapter seeking via `seekTutorialChapter`, all 11 lessons, lesson destinations and `/tutorials` links; no autoplay.
- **Chapter 07:** full-bleed dusk return to the landscape with moon, stars, hills, forest, dotted thread path, Otto on the ridge, download/workspace actions, and the complete footer (Explore / Learn / Wrazy, support, privacy, terms, Wrazy HQ). Clean `/`, `/downloads`, `/tutorials` destinations use the public subdomain, while `/work-os/workspace`, `/privacy` and `/terms` stay on `https://app.wrazyhq.com`; downloads/tutorials routes and flows are untouched.
- **Supporting:** self-hosted `InstrumentSerif-Italic.woff2` (+ OFL license) with exact public proxy allowlist; fresh optimized Paper Trail webp captures; updated landing metadata with canonical/public origins on `https://work-os.wrazyhq.com`, and the Daylight OG image at the stable public `/opengraph-image` route (served from `src/app/work-os/opengraph-image.tsx`, outside the route group, so Next 16 does not append a private hash suffix); `docs/design/areas/public-site.md` updated to record Daylight and the public-subdomain boundary.

## Public site subdomain and redirects

- **Public host (`work-os.wrazyhq.com`):** `/`, `/downloads`, `/downloads/thank-you/{windows,macos}`, `/tutorials`, `/tutorials/[slug]` and `/opengraph-image` rewrite internally to the `/work-os/(site)` route group. Public assets stay on `/site/work-os/`, `/fonts/InterVariable.woff2` and `/fonts/InstrumentSerif-Italic.woff2`; installer bytes and checksums stay on the same-origin `/downloads/work-os/...` endpoints.
- **App host (`app.wrazyhq.com`, alias `app.wrazyos.com`):** `/work-os`, `/work-os/downloads*`, `/work-os/tutorials*`, `/work-os/welcome*` and `/work-os/opengraph-image` return 308 to the matching clean public URL with query strings preserved. `/work-os/workspace`, login, APIs, employee/admin routes and cookies stay on the app origin.
- **Public host boundary:** legacy public paths on the subdomain also 308 to clean paths; workspace/auth/API/platform paths redirect to the app origin; unknown or adjacent public paths return 404 instead of opening a workspace surface.
- **Links and metadata:** canonical and Open Graph metadata use `https://work-os.wrazyhq.com` and clean paths; public navigation uses clean relative paths; workspace, privacy, terms and Wrazy HQ links use `https://app.wrazyhq.com`; the onboarding modal's desktop download link points to the public downloads page. Legacy welcome routes redirect to the public site.
- **Local verification:** the public host is simulated with `http://work-os.localhost:5370` (Next resolves `work-os.localhost` to loopback). The app host redirects were verified with `Host: app.wrazyhq.com` against the same production build.

## Creative comparison with the approved prototype

Preserved Daylight's defining identity: warm cream stationery, deep ink, oversized tightly tracked editorial type, italic serif accent, cobalt/lime/orange palette, printed rules/crop marks/airmail/barcode details, original engraved landscape, friendly Otto, and the initial hero composition.

Elevated beyond the prototype:

- The hero scene is a layered, authored SVG world with independent depth layers, day-specific ink palettes, moving birds and clouds, a glowing dusk horizon, an accessible scrubber, conditioned parallax, and a fully alive Otto rig with blink, gaze, mood, greeting and celebrate states.
- The full page now follows one coherent seven-chapter workday narrative; planning, recap and report demos share state so a visitor sees their checked-off task and context travel into the finished letter.
- Real Paper Trail desktop captures replace older generic screenshots; the tour adds keyboard navigation, live descriptions and focus-managed enlargement.
- The tutorial section is a real film library with working video/captions/chapters and every lesson destination, not a static card.
- The close returns to the same landscape world at dusk with Otto, completing the story and carrying the download CTA and full footer.
- Mobile is composed rather than squeezed, with deliberate single-column rhythm, touch-sized targets, and a responsive dusk composition that keeps moon and Otto in view.

## Rendered evidence

Saved in this folder:

- [full-desktop.webp](full-desktop.webp) — full-page desktop at 1366×768 (after interactions), 1366×6290.
- [full-mobile.webp](full-mobile.webp) — full-page mobile at 390×844, 390×9215.
- [hero-morning.webp](hero-morning.webp), [hero-afternoon.webp](hero-afternoon.webp), [hero-evening.webp](hero-evening.webp) — completed transition states at 1366×768.
- [hero-reduced.webp](hero-reduced.webp) — reduced-motion state with static success face and disabled motion control.
- [hero-1366x768.webp](hero-1366x768.webp), [hero-1366x650.webp](hero-1366x650.webp), [hero-1024x768.webp](hero-1024x768.webp), [hero-720x900.webp](hero-720x900.webp), [hero-390x844.webp](hero-390x844.webp), [hero-320x740.webp](hero-320x740.webp), [hero-1920x1080.webp](hero-1920x1080.webp) — responsive initial viewport evidence; 1366×768 and 1366×650 show the headline, actions, illustration and time controls within the first viewport.
- [demo-desktop.webp](demo-desktop.webp), [report-dialog.webp](report-dialog.webp), [tour-desktop.webp](tour-desktop.webp), [films-desktop.webp](films-desktop.webp) — interactive sections and preview states.
- [daylight-walkthrough.mp4](daylight-walkthrough.mp4) — ~25s recording of time-of-day motion, Otto greeting, task completion, product tour chapters and dusk close.

## Checks run and results

### Initial Daylight implementation

- Focused contract suite — **36/36 passed** (helper behavior, punctuation, landing contracts, route boundaries, font/public route test, social preview, companion identity hash).
- `npm run work-os:test:site` — **74/74 passed**.
- `npm run work-os:typecheck` — **passed** (exit 0).
- `./node_modules/.bin/next build --webpack` — **passed** (exit 0). This worktree uses a symlinked `node_modules` outside the repository, so Turbopack cannot resolve the package tree; webpack is the known worktree fallback. The broken `node_modules/@anomaly` symlink target `/tmp/opencode/tear-install` was restored with `@anomaly/tear@0.3.0` outside the repository; no dependency files changed.
- `WORK_OS_SITE_URL=http://localhost:5370 node test/work-os-daylight.browser.mjs` — **passed**: 8 viewport classes (320×740 through 1920×1080) with no horizontal overflow or browser errors; 1366×768 and 1366×650 first-viewport fit; one `h1`; self-hosted Instrument Serif loaded; skip-link contrast ≥4.5; Morning/Afternoon/Evening + scrubber keyboard; Otto celebrate, pause/resume, reduced motion, static fallback; task → recap confirm/amend → report summary/preview/Escape focus restore/reset consistency; tour chapter buttons, Arrow keys, enlarge dialog/Escape focus restore; tutorial video no autoplay, `preload="none"`, captions, chapter announcement, lesson switch and destinations; no-JS content; missing motion chunk/fallback art; downloads/tutorials sibling routes remain light.
- Full `npm run work-os:test` — **passed** (1876 passed, 16 skipped, 0 failed; 1892 total).

### Public subdomain move (`3050ff48`)

- Focused route/onboarding/social/doc tests — **48/48 passed** (`work-os-landing-routes`, `landing-public-routes`, `work-os-welcome-routes`, `work-os-social-preview`, `work-os-download-guides`, `work-os-welcome-page`, `work-os-onboarding-web`, `work-os-daylight`, `work-os-companion-site`).
- `npm run work-os:test:site` — **75/75 passed**.
- `npm run work-os:typecheck` — **passed** (exit 0).
- ESLint on changed source/test files — **0 errors**; 2 pre-existing warnings in `TutorialLibrary.tsx` (`no-img-element`, `role-supports-aria-props`) remain from the earlier Daylight commit.
- `./node_modules/.bin/next build --webpack` — **passed** (exit 0); public host preview returned 200 for `/`, `/downloads`, `/tutorials`, `/tutorials/eod-draft`, `/downloads/thank-you/windows` and `/opengraph-image` (`image/png`); legacy paths on the public host 308 to clean paths; workspace/auth/API paths on the public host 308 to `https://app.wrazyhq.com`; legacy app-host public paths 308 to the public subdomain; app-host `/work-os/workspace` still redirects to `/login`; unknown/adjacent public-host paths 404. Rendered metadata on `/` uses canonical/OG URL `https://work-os.wrazyhq.com` and `/opengraph-image`.
- Browser checks against the local production server via `http://work-os.localhost:5370`:
  - `WORK_OS_SITE_URL=http://work-os.localhost:5370 node test/work-os-daylight.browser.mjs` — **passed**, including client-side navigation through the host rewrite from `/` to `/tutorials` and `/downloads`.
  - `WORK_OS_SITE_URL=http://work-os.localhost:5370 node test/work-os-control-palette.browser.mjs` — **passed** on desktop and mobile (pale-green download/tutorial controls, focus/hover, light sibling routes, red install warning, Daylight landing).
  - Local installer bytes are not configured in this checkout (`/downloads/work-os/windows` returned 503 locally), so the real download-flow browser check is run against production after deployment.
- Full `npm run work-os:test` — **passed** on commit `3050ff48` (1876 passed, 16 skipped, 0 failed; 1892 total; 24m29s under heavy concurrent host load).
- Agent OS convergence (PR #143):
  - Focused suites — **73/73 passed** across route boundary, welcome, social preview, onboarding, companion site, Agent OS surface, global activity, global SEO activity and Agent API docs checks.
  - `npm run work-os:typecheck` — **passed**.
  - Agent OS local production build (`next build --webpack`) — **passed**. The build lists `/work-os/opengraph-image` as a routed metadata endpoint and the host-aware proxy is present.
  - Agent OS local production preview (port 5371, `BETTER_AUTH_SECRET` dummy env for local boot): public host returned 200 for `/`, `/downloads`, `/tutorials`, `/tutorials/eod-draft`, `/downloads/thank-you/windows` and `/opengraph-image`; app host returned 200 for the Trail landing at `/` and `/login`; legacy app-host public routes returned 308 to `https://work-os.wrazyhq.com`; app-host `/work-os/workspace` returned 307 to `/login`; public-host workspace returned 308 to the app origin; canonical/OG metadata resolved to `https://work-os.wrazyhq.com`.
  - Browser checks against the Agent OS preview: `WORK_OS_SITE_URL=http://work-os.localhost:5371 node test/work-os-daylight.browser.mjs` — **passed** with no browser console errors; the Agent OS platform shell renders no `data-shell-frame` chrome on public pages; `node test/work-os-control-palette.browser.mjs` — **passed** desktop/mobile.
  - Integration fix found by the preview: Agent OS root layout wraps the site in `Shell`, `ActivityCenterProvider` and `GlobalTour`; clean public routes were not recognized as public, causing cross-origin `/api/auth/get-session` fetches (CORS console errors) and console chrome on downloads/tutorials. Root layout now detects the public host (`src/lib/work-os-public-host.ts`) and passes `publicSiteHost` to those three components, which skip the auth probe, activity polling, floating controls and tour, and render bare.
  - Full Agent OS Work OS suite — **passed**: migration 4/4; main suite **1113 passed, 0 failed** (145s). Agent OS CI `verify` also passed (lint, typecheck, shared-package check, vault Rust tests, work-os:test).
  - Browser test cleanup: the Daylight browser suite now explicitly uses clean `/`, `/downloads`, `/tutorials` routes (no legacy redirect hops) and accepts `WORK_OS_LANDING_MOTION_CHUNK` for deployed-build failure probing.

### Production deployment and verification (2026-12-22)

- **Merge and deploy:** merged Agent OS PR #143 (`2f4969c7b`) into `main`; VPS preflight passed and `npm run redeploy` completed atomically. Web and cloudflared services are active. The production build initially hit stale `.next/types` from the previous build that still referenced the removed `(site)/opengraph-image/route.tsx`; removed the generated `.next/types` and root `tsconfig.tsbuildinfo` (non-runtime type files; live `.next` untouched) and the redeploy succeeded. This is a known follow-up for route deletions on the VPS checkout.
- **Routing infrastructure:** backed up `/home/dev/.cloudflared/config.yml` (`config.yml.bak-2026-12-22`), added the `work-os.wrazyhq.com` ingress rule to `http://localhost:3000` with explicit `originRequest.httpHostHeader: work-os.wrazyhq.com`, restarted cloudflared, and created the proxied CNAME for `work-os.wrazyhq.com` to tunnel `wrazyos` (`fbe97030-51db-4f15-b8e3-db7b208c3178`) in the `wrazyhq.com` zone. Removed the erroneous `work-os.wrazyhq.com.wrazyos.com` record that cloudflared initially added because its login token is scoped to `wrazyos.com`.
- **Live HTTPS checks (Cloudflare edge 104.21.49.107 / 172.67.189.192; TLS verified):**
  - Public clean routes returned 200: `/`, `/downloads`, `/tutorials`, `/tutorials/eod-draft`, `/downloads/thank-you/windows`, `/downloads/thank-you/macos`, `/opengraph-image` (`image/png`, 75,455 bytes), `/downloads/work-os/windows/checksums` (`text/plain`, 958 bytes), `/site/work-os/daylight/my-day.webp`, `/fonts/InstrumentSerif-Italic.woff2`, `/fonts/InterVariable.woff2`.
  - Public-host legacy/trailing paths (`/work-os`, `/work-os/downloads`, `?channel=nightly`, `/work-os/tutorials/eod-draft`, `/work-os/welcome/downloads`, `/downloads/`, `/tutorials/`) returned 308 to clean public URLs with query preserved.
  - Public-host protected/platform paths (`/work-os/workspace`, `/work-os/today`, `/login`, `/api/work-os/me/day`, `/privacy`, `/terms`) returned 308 to `https://app.wrazyhq.com`; unknown/adjacent paths (`/unknown-path`, `/tutorials/eod-draft/private`) returned 404.
  - App-host legacy public paths (`/work-os`, `/work-os/downloads?channel=nightly`, `/work-os/tutorials/eod-draft`, `/work-os/welcome/downloads`, `/work-os/opengraph-image`) returned 308 to the matching public subdomain URLs; the `app.wrazyos.com` alias did too. App-host protected routes still returned 307 to `/login?redirect=...`; app root (Trail landing, title `Wrazy HQ — Give work a trail.`) and `/login` returned 200. Public root title is `Work OS by Wrazy — A day with Otto · Wrazy HQ`.
  - Public canonical/OG metadata verified: `https://work-os.wrazyhq.com`, `https://work-os.wrazyhq.com/opengraph-image`; downloads canonical/OG verified at `https://work-os.wrazyhq.com/downloads`.
- **Live browser checks:** Daylight production browser suite passed against `https://work-os.wrazyhq.com` (using the production motion chunk `86127.9d0ca2de37598ccb.js` for the blocked-motion failure probe) and the control-palette browser suite passed desktop/mobile. On the production VPS, the real download-flow script passed the Windows and macOS detected-download, dropdown keyboard, real installer download, checksum match, warning-first guide and responsive cases; its final unknown-device fallback assertion was inapplicable because Chromium exposed `navigator.userAgentData.platform = "Windows"` even with the overridden test user agent (server HTML still carries the unknown-device fallback message, verified via curl).

## CodeRabbit review

One `coderabbit review --agent --base-commit 3e6b62fb` pass completed on the initial Daylight branch with 5 findings, all addressed in the follow-up commit:

- **Reset celebration:** `DaylightOtto` now celebrates only when `celebrateSignal` increases; a sample-day reset 3→0 returns Otto to idle. Added a browser assertion that both demo Otto instances remain idle after reset (verified RED on the previous build, then GREEN on the fixed build).
- **Motion toggle semantics:** removed `aria-pressed` from the changing-label button ("Pause motion" / "Resume motion" / disabled "Reduced motion is on") so the accessible name and action are unambiguous; static test updated.
- **Motion-chunk failure probe:** `landingMotionChunk()` now requires both `startLandingMotion` and `registerPlugin`, selecting the lazy GSAP motion module rather than an importer chunk; verified against the production build (lazy chunk `3111.*.js`, 1870 bytes).
- **Summary punctuation:** `buildReportSummary` now adds terminal punctuation to employee context without doubling existing punctuation; added unit coverage.
- **Film micro-type:** raised the film stamp, chapter number/time and lesson metadata floor to 11px on desktop and mobile; narrow-screen override removed.

A second `coderabbit review --agent --base-commit e04e96eb` pass completed for the public subdomain move with one question-level finding:

- **Root-relative links on each supported host:** verified no change needed. The landing is only served on the public Work OS hosts (`work-os.wrazyhq.com` and local `work-os.localhost`), where `src/proxy.ts` rewrites `/downloads`, `/tutorials` and lesson/download paths to the site route group. The app hosts (`app.wrazyhq.com`, `app.wrazyos.com`) permanently redirect `/work-os` to the public host, so the public landing never renders there with unresolved relative links. Unrecognized hosts such as plain `localhost` are dev-only and documented to use `work-os.localhost` for public-site preview.

## Service availability

- **CodeRabbit:** initial Daylight pass completed on commit `029ea873`; public-subdomain pass completed on `e04e96eb` (after retrying through the free-plan rate-limit window). All valid findings addressed.
- **TestSprite:** unavailable — `testsprite auth status` returns `API key is invalid or revoked` for the configured key (`requestId: cli_ce04a354-7c5a-4097-a270-d6f658d22f4d`); no setup or credential rotation attempted.

## Limitations / not done by design

- No release publication, companion version bump, database migration, or desktop change.
- `/privacy` and `/terms` platform pages are served by the deployed platform shell on `app.wrazyhq.com`; landing links preserve those destinations. `/work-os/workspace` stays behind the authoritative session gate.
- Root Turbopack build remains blocked by the symlinked worktree package tree; webpack fallback succeeded as documented above.
- The download-flow script's synthetic unknown-device fallback assertion is browser-environment-dependent (Chromium exposes Windows in `userAgentData` despite a custom user agent); production server HTML and curl verification confirm the fallback copy, and the real Windows/macOS download cases passed.
- No live employee account, workspace data, or database was modified during verification.
