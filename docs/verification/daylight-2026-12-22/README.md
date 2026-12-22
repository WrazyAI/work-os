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

- `node --import tsx --test test/work-os-daylight.test.mts test/work-os-welcome-page.test.mts test/work-os-landing-routes.test.mts test/landing-public-routes.test.mts test/work-os-social-preview.test.mts test/work-os-companion-site.test.mts test/work-os-test-discovery.test.mjs` — **passed** (36/36; helper behavior, punctuation, landing contracts, route boundaries, font/public route test, social preview, companion identity hash).
- `npm run work-os:test:site` — **74/74 passed** (final commit, including review fixes).
- `npm run work-os:typecheck` — **passed** (exit 0).
- `npx eslint <changed TS/TSX/MJS files>` — **passed** (0 errors, 0 warnings).
- `./node_modules/.bin/next build --webpack` — **passed** (exit 0; `/work-os` static; 51 static pages generated; final metadata route emits `/work-os/opengraph-image` and returns 200 `image/png`, 75,928 bytes). Note: this worktree uses a symlinked `node_modules` outside the repo root so Next/Turbopack cannot resolve the package tree (`Could not find the Next.js package`); webpack fallback is the known pre-existing worktree limitation documented in the 2026-12-21 Paper Trail verification notes. To complete the webpack fallback's TypeScript pass, the existing broken `node_modules/@anomaly` symlink target `/tmp/opencode/tear-install` was restored with `@anomaly/tear@0.3.0` outside the repository; no project dependency files changed.
- `WORK_OS_SITE_URL=http://localhost:5370 node test/work-os-daylight.browser.mjs` — **passed** against the production server: 8 viewport classes (320×740 through 1920×1080) with no horizontal overflow or browser errors; 1366×768 and 1366×650 first-viewport fit; one `h1`; self-hosted Instrument Serif loaded; skip-link contrast ≥4.5; Morning/Afternoon/Evening + scrubber keyboard; Otto celebrate, pause/resume, reduced motion, static fallback; task → recap confirm/amend → report summary/preview/Escape focus restore/reset consistency; tour chapter buttons, Arrow keys, enlarge dialog/Escape focus restore; tutorial video no autoplay, `preload="none"`, captions, chapter announcement, lesson switch and destinations; no-JS content; missing motion chunk/fallback art; downloads/tutorials sibling routes remain light with existing playback/download contracts.
- Full `npm run work-os:test` — **passed** on the implementation commit (1876 passed, 16 skipped, 0 failed; 1892 total, 12m38s). After the CodeRabbit review fixes, the focused 36 tests, 74-test site suite, typecheck, ESLint, production build and full production browser suite were rerun and passed.

## CodeRabbit review

One `coderabbit review --agent --base-commit 3e6b62fb` pass completed with 5 findings, all addressed in the follow-up commit:

- **Reset celebration:** `DaylightOtto` now celebrates only when `celebrateSignal` increases; a sample-day reset 3→0 returns Otto to idle. Added a browser assertion that both demo Otto instances remain idle after reset (verified RED on the previous build, then GREEN on the fixed build).
- **Motion toggle semantics:** removed `aria-pressed` from the changing-label button ("Pause motion" / "Resume motion" / disabled "Reduced motion is on") so the accessible name and action are unambiguous; static test updated.
- **Motion-chunk failure probe:** `landingMotionChunk()` now requires both `startLandingMotion` and `registerPlugin`, selecting the lazy GSAP motion module rather than an importer chunk; verified against the production build (lazy chunk `3111.*.js`, 1870 bytes).
- **Summary punctuation:** `buildReportSummary` now adds terminal punctuation to employee context without doubling existing punctuation; added unit coverage.
- **Film micro-type:** raised the film stamp, chapter number/time and lesson metadata floor to 11px on desktop and mobile; narrow-screen override removed.

## Service availability

- **CodeRabbit:** review completed on commit `029ea873` (free plan); all valid findings fixed above.
- **TestSprite:** unavailable — `testsprite auth status` returns `API key is invalid or revoked` for the configured key (`requestId: cli_ce04a354-7c5a-4097-a270-d6f658d22f4d`); no setup or credential rotation attempted.

## Limitations / not done by design

- No merge, deployment, release publication, version bump, or production infrastructure change.
- `/privacy` and `/terms` platform pages are not present as local routes in this Work OS checkout (they are served by the deployed platform shell; live URLs return 200); landing links preserve the exact destinations. `/work-os/workspace` stays behind the authoritative session gate.
- Root Turbopack build remains blocked by the symlinked worktree package tree; webpack fallback succeeded as documented above.
- Tutorial videos and download endpoints were exercised in the browser and sibling-page tests; actual installer downloads were not fetched during landing verification.
- No live employee account, workspace data, or database was modified.
