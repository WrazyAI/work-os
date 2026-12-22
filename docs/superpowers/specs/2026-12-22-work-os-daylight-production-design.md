# Work OS Daylight production landing — design

**Date:** 2026-12-22
**Status:** Approved direction from the operator (prototype branch `codex/paper-product`, commit `e0a4c9e3`). This document records the production design decisions for implementation.

## Intent

Replace the Good Company landing at `/work-os` with the approved **Daylight** direction: a warm, stationery-inspired, editorial product website that introduces Work OS through one employee's workday with Otto. It should feel like a sibling of the Trail direction (paper, ink, cobalt, lime, orange) while having its own personality: illustrated, storybook-like, interactive, and centred on Otto's companionship.

Audience: people who will use Work OS during their working day, plus evaluators who need to understand what the product actually does without marketing inflation.

Single job of the page: make the visitor understand the workday loop (plan → check in → review report), meet Otto, trust the human approval boundaries, and download Work OS.

## Goals

- Preserve Daylight's identity: cream stationery, deep near-black ink, oversized tight editorial type, cyan/cobalt blue, lime, warm orange, italic accents, printed rules and annotations, original engraved landscapes, approachable configured Otto.
- Make the hero a memorable, living illustrated scene with Morning / Afternoon / Evening states, distinct palettes and product messages, continuous coordinated transitions, pointer-responsive depth, and an alive Otto.
- Tell the full workday story across seven chapters, with tactile interactive demos for planning, recap review, and end-of-day drafting that share local sample data.
- Show genuine, current Paper Trail desktop screenshots in an interactive tour with enlargement.
- Integrate the existing tutorial film library with real videos, captions, chapters, and lesson destinations.
- Return to the dusk landscape for a memorable download close.
- Keep the product's approval boundaries explicit: Otto observes, suggests, drafts and recaps; the employee confirms, amends and submits.
- Ship maintainable, accessible, responsive, motion-safe, performant production code.

## Non-goals / anti-goals

- No generic SaaS card grid, glassmorphism, decorative blobs, stock art, invented metrics or testimonials, or repeated icon-title-description rows.
- No redesign of `/work-os/downloads`, `/work-os/tutorials`, authentication, workspace, desktop companion, data, release metadata or unrelated routes.
- No changes to download/installation workflows, platform detection, Stable/Nightly separation, or installation warnings.
- No prototype switcher, prototype HTML docs, demo infrastructure or development-only UI in production.
- No scroll hijacking, mandatory loading gate, hidden-by-default content, or animation-dependent content.
- No fake auto-submission or silent approvals. All demo data is local, labelled as sample, and never leaves the page.

## Constraints and existing contracts

- Repository: `/home/maigreeks/projects/work-os`; worktree from latest `origin/main`; ledger task tracked through `scripts/work-os-ledger.mjs`.
- Preserve destinations: `/work-os`, `/work-os/downloads`, `/work-os/tutorials`, `/work-os/workspace`, `/privacy`, `/terms`; preserve `WORK_OS_SITE.nav` and public route boundary tests.
- Self-hosted fonts only; no render-blocking external resources. Existing `InterVariable.woff2` stays the primary face. Add one small self-hosted **Instrument Serif Italic** (OFL) for expressive italic accents such as *Otto.*, matching the approved direction without a font CDN.
- Reuse installed GSAP 3.14.2. Add no new runtime dependencies.
- Keep native scrolling, server-rendered initial content, reduced-motion support, keyboard access, focus restoration, hover/focus states, and pause control.
- All product imagery must be local, genuine Paper Trail desktop captures with demonstration data.
- Existing `SiteHeader` / `SiteFooter` continue to serve downloads/tutorials unchanged in their light/dark treatments; the landing adds a daylight treatment.

## Approved art direction in production

### Tokens

- Paper/stationery: `#f3f1e9`; raised sheet `#fffdf6`; deep paper `#e8e4d7`.
- Ink: `#191b16`; soft ink `#62645c`; rule `rgba(25, 27, 22, .16)` / strong `.34`.
- Lime: `#d2fc64`; lime ink `#171914`; ticket muted `#424b2e`.
- Cobalt: `#344fe4`; cobalt print `#2847cd`; cobalt bright `#2b48c9`.
- Orange: `#ff643a`; soft orange `#ff8a63`.
- Dusk support: deep indigo `#191734`, violet `#34327e`, moon cream `#fff8db`.
- Focus: ink on paper `#191b16`; cobalt `#344fe4` on light; cream/white on dark. Minimum AA for text controls.
- Typography roles: Inter variable for display/body/labels (display weight ~720, tight `-0.07em`), Instrument Serif italic for accent words/letter greeting, ui-monospace for small printed annotations and data. Small caps annotations uppercase with tracking `0.06–0.08em`.
- Geometry: mostly square/sharp printed sheet edges or modest 10–16px paper radius; pills only for true segmented controls/buttons; no blanket rounded-card UI.

### Signature

The **living print**: a square `FIG. 01 / MY DAY` illustrated card whose engraved landscape and configured Otto are the fixed stage; time of day physically relocates the sun/moon, shifts the sky and landscape printing inks, moves birds and clouds, and changes Otto's posture while the copy crossfades through the workday. The same landscape returns as a wide dusk close.

### Page rhythm

1. **01 A day with Otto** — cream hero, two columns: editorial copy/CTA left; illustrated print, time controls, scrubber, and live caption right. At 1366×768 the headline, CTAs, scene and time controls are visible in the initial viewport.
2. **02 Start with a plan** — cream with a tactile stationery composition: printed task ledger sheet, lime Up Next ticket, cobalt focus card, pencil annotations. Interactive checkoff demo updates Up Next and the day's record.
3. **03 Keep the thread** — cream/cobalt/ orange editorial recap: a taped orange check-in memo and Otto companion; visitor can confirm the suggested recap or add/edit context. Copy distinguishes observed activity, suggestion, confirmation, and amendment.
4. **04 Finish with a report** — deep ink/indigo desk with an airmail-striped Paper Trail letter sheet, stamp, DRAFT stamp, completed lines from chapter 02, context from chapter 03, editable summary, and letter preview dialog. Clearly sample data and never submitted.
5. **05 Inside Work OS** — cobalt print stage with genuine Paper Trail screenshots, chapter list, prev/next, keyboard arrows, output counter, and accessible expand dialog.
6. **06 Learn the product** — warm paper editorial film library: real tutorial video player with captions and chapter navigation, lesson index including all published tutorials, and destinations to each lesson / full library.
7. **07 Take Otto with you** — full-bleed dusk landscape return with moonlight, forest, Otto on the ridge, download CTA, workspace link, and full footer navigation/support/privacy/legal links.

## Interaction and motion architecture

- `LandingMotion` owns one motion context (`paused`, `reduced`, `toggle`) and a single accessible pause/resume control in the daylight header. It sets `data-motion-paused`; CSS turns off all nonessential animation, Otto idles stop, and GSAP is disposed. Reduced motion is detected via `prefers-reduced-motion`; the control reports reduced motion and stays disabled.
- `landing-motion.ts` is dynamically imported only after mount and only when motion is allowed. It uses GSAP with owned context + IntersectionObserver reveals and restrained ScrollTrigger parallax/line draws. No scroll hijacking. Late chunks do not pull already-read content offscreen; server content remains visible if JS fails.
- Hero time state is shared between buttons and an accessible range input (`Morning`, `Afternoon`, `Evening`, scrub range with step stops for keyboard/touch). CSS custom properties + transitions coordinate palette, sun/moon, clouds, birds, fields, captions and Otto mood. Pointer parallax is rAF-throttled, fine-pointer only, and disabled when paused/reduced/offscreen/hidden.
- `DaylightOtto` parses the configured `studio-otto.svg` rig, preserves identity, and layers site-only acting: natural blink, pointer gaze, subtle head/idle movement, time-of-day posture, click greeting/celebration with the canonical success face, and a small celebration when a demo task completes. Idle work suspends offscreen and in hidden tabs. If the rig fetch fails, the static configured SVG remains.
- All interactive demo state lives locally in `DaylightDemo` (chapters 02–04). Pure data/summary helpers live in a testable module. A reset control restores the sample day.
- Product tour image changes use a short transform/opacity transition; dialog uses native `<dialog>` with explicit focus restore and Escape/backdrop close. Tutorial player uses the existing `seekTutorialChapter` contract and native video controls, `preload="none"`, captions track, and no autoplay.

## Accessibility and resilience

- Single `<h1>`, semantic section headings/labels, skip link, visible focus-visible styles, ≥40px touch targets on touch layouts.
- Status/selection conveyed with text/ARIA as well as colour; live regions for time caption, recap status, chapter selection and report preview.
- Time controls, scrubber, task checkboxes, recap actions, report edit/preview, tour controls/dialog, video/chapters, pause control, navigation and footer links all keyboard operable.
- Mobile is composed deliberately from 320px up: hero stacks with headline first, scene sized for touch, controls wrap/fit; chapters use single-column editorial layouts, sticky elements removed, dialogs scrollable, no horizontal overflow.
- Slow/unavailable assets: semantic poster fallbacks, explicit image dimensions/aspect ratios, video preload none, Otto static fallback, fonts swap gracefully, and no essential copy depends on animation or third-party requests.
- Performance: avoid continuous rAF when not needed; suspend offscreen/hidden animations; use local optimized images with `next/image` (`sizes`, lazy except where needed), self-hosted fonts, minimal client components and no new dependencies.

## Files (high level)

- Replace landing composition in `src/modules/work-os/marketing/LandingPage.tsx`; update `LandingMotion.tsx`, `landing-motion.ts`, `landing.module.css`, `SiteChrome.tsx`, `site.module.css`.
- Add new focused components/styles: `DaylightHero.tsx`, `DaylightOtto.tsx`, `DaylightLandscape.tsx`, `DaylightDemo.tsx`, `DaylightTour.tsx`, `DaylightFilms.tsx`, `DaylightClosing.tsx`, plus CSS modules and a pure `daylight-demo.ts` helper. Remove/replace unused old `ProductTheater.tsx` usage (and old landing-only components if no consumers remain).
- Add local assets under `public/site/work-os/daylight/` (fresh Paper Trail screenshots: my day, tasks, task details, EOD review, finished report) and `public/fonts/InstrumentSerif-Italic.woff2` + license.
- Update tests: `test/work-os-welcome-page.test.mts` to Daylight contracts; add `test/work-os-daylight.test.mts` for demo/report helper and static contracts; replace/update browser verification script to `test/work-os-daylight.browser.mjs` and keep light sibling page checks.
- Update `docs/design/areas/public-site.md` to document the approved Daylight landing treatment; update metadata/OG image for the landing while preserving route tests.
- No edits to downloads/tutorials routes, workspace, auth, desktop app, release metadata or unrelated files.

## Verification plan

- Unit/static node tests for landing contracts, demo helpers, route boundaries, social metadata, tutorial destinations.
- Typecheck, lint touched files, production build.
- Start local production/dev preview; use real browser (browse/Playwright) at 320, 390, 720, 1024, 1366×768, 1366×650, 1440×900, 1920×1080: screenshots, console errors, horizontal overflow, hero fit, time controls/scrubber, Otto click/pause/reduced motion, demo flow (complete task → recap → report → preview/reset), tour controls/dialog/keyboard, tutorial video/chapters/no autoplay, navigation/download/tutorial destinations, no-JS/static content, slow/failed assets.
- Short screen recording of primary interactions/motion; compare against prototype screenshots and Paper Trail screenshots.
- CodeRabbit review if available; TestSprite recheck availability; report exact limitations if services unavailable.
- Commit, push, open draft PR; do not merge/deploy/release without explicit operator approval.
