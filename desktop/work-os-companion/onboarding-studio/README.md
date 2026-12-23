# Onboarding studio

Four interactive directions for the companion's first run, and two reveals of
the redesign for people who already set up: one for My Day, one for
Administration. This is design exploration. Nothing here is imported by the app or included in its build.

```bash
cd desktop/work-os-companion && npx vite --config vite.onboarding.config.ts
```

| Page | Address |
|---|---|
| Gallery | http://127.0.0.1:5316/onboarding-studio/ |
| First Edition | http://127.0.0.1:5316/onboarding-studio/first-edition/ |
| Arrival | http://127.0.0.1:5316/onboarding-studio/arrival/ |
| Assembly | http://127.0.0.1:5316/onboarding-studio/assembly/ |
| Assembly 2.0 | http://127.0.0.1:5316/onboarding-studio/assembly-2/ |
| Redesign reveal | http://127.0.0.1:5316/onboarding-studio/reveal/ |
| Admin reveal | http://127.0.0.1:5316/onboarding-studio/reveal-admin/ |

The **Prototype** button in the title bar changes the person, screen, theme,
motion and simulated failures. The same settings work in the address:

- `step`: `connect`, `you`, `work`, `week`, `privacy`, `ready`, `myday`
- `persona`: `new`, `returning`, `missing`, `long`, `flexible`
- `at` (connect only): `waiting`, `slow`, `failed`, `connected`
- `auth`: `browser`, `expired`, `mismatch`, `offline`, `slow`
- `save`: `conflict`, `offline`; `submit`: `fail`
- `suggest` (Assembly 2.0 and the reveal): `slow`, `fail`
- `queue` (admin reveal only): `clear`
- `theme`: `light`, `dark`; `motion`: `reduced`; `text`: `medium`

## Simulated

Sign-in, the browser page, autosave, conflicts, submission and attendance.
The only outside call is Assembly 2.0's role suggestions, below. Progress lives in `sessionStorage` under
`onboarding-studio:<direction>`, apart from the app's own onboarding progress.
My Day is the existing Paper Trail preview with its own sample data.

## Taken from the app

Required and optional fields, line-of-work suggestions
(`packages/work-os-shared/src/onboarding.ts`), consent wording and policy
version, the five-minute single-use approval, administrator review of hours,
and which facts come from the workspace.

## What a production version needs

| Prototype | Existing piece | Gap |
|---|---|---|
| Connect | `ConnectScreen.tsx`, `auth.ts` | Copying the sign-in link is new |
| Stop connecting | `discardPendingAuthentication` | Refusing in the browser is not reported to the app |
| You | `Onboarding.tsx` | The onboarding response has no workspace name |
| Work | `onboarding.ts` | Reordering listed work is left out of first run |
| Work, own role | `validateArchetypeSelection` | It rejects specialties outside the catalogue, and suggestions need an authenticated, rate-limited route |
| Week | `WorkArrangementFields.tsx` | None |
| Privacy | `Onboarding.tsx` | None. Keep the wording verbatim |
| Done | Paper Trail My Day | Assembly's model must follow My Day's layout |

## Assembly 2.0

The fourth prototype, built from Assembly with Arrival's playfulness and First
Edition's privacy page. It takes the same URL parameters as the others and
saves nothing outside this browser.

- Every hand interaction (parts, hours, picking Otto up, the Lift tab) has an
  ordinary control that does the same thing. Any key or click skips the ending.
- The ending opens the companion's fixture My Day in a same-origin frame. A
  production version would render the real page instead.
- `geometry.ts` holds My Day's measured positions and the folded sidebar's rows,
  for windows from 900 to 1920 wide and both sidebar densities. Measure them
  again when that layout changes, or the parts will land beside their regions.
- Otto is the app's own `StudioOtto`. `stage.ts` springs his shoulders, elbows
  and head through the rig's pose variables (`--left-upper`, `--left-fore` and so
  on). `FEET`, `CROWN` and the landing in `finale` use its measurements, and
  `InHand` repeats its two arm joints. If the drawing changes, change those too.
- The title bar is the app's own `AppMenuBar` with `window-chrome.css`, so it
  follows the app. `TitleBar.tsx` gives it the labels `App.tsx` uses: only Quit
  in the menu until My Day opens, then every place and the shift. Menu items do
  nothing here except Toggle sidebar. Its few borrowed colours are repeated in
  `studio.css`, and `titleBar.test.ts` fails if they stop matching the app.
  `platform=macos` in the address shows the Mac version. The Prototype button is
  not part of the bar. The first three directions keep their drawn bar.
- `Rail` in `parts.tsx` is a drawn copy of `SidebarNav`. The real one becomes a
  bottom bar in small windows and takes the keyboard, so it can't be used on the
  board. Change both together.
- The sample My Day adds the bell and the person to the sidebar, as the app does.
- "Something else" gets live AI suggestions: six specialties from the
  description, then daily details from the description and the picks. The preview
  server asks (`suggest.server.ts`) with the app's model map and the
  `OPENROUTER_API_KEY` of this checkout or the main one, so the key never reaches
  the page. Only the description and the picked specialties are sent.
- `suggestions.ts` holds the prompts, limits and merging. Whatever the person
  picked, added or removed survives a new suggestion. If none arrive, their own
  words become the starting list, so the page never waits on the service.
- Sound is synthesised and off by default.

## What the app shares

Both reveals run in the app (`docs/design/areas/startup.md`, "Redesign
welcomes"). Their scenes live in `src/welcome/` and are used by both. Here a
sample page stands behind them in a frame and `journey.ts` simulates every
answer; nothing in the studio signs in, saves or completes anything. The app
never imports from `src/onboarding-studio/`.

## Redesign reveal

For someone whose setup is finished. The old My Day hangs in front of the
blueprint like a poster. Otto lifts a corner and takes it down, the person picks
"Show me my day" or "Check my setup first", and the board builds itself. It is
Assembly 2.0 with `returning` set, so the table, parts and ending are the same
code. In the address, `step=ready` is the check and `connect` is the old page.

- `src/welcome/old/day/` holds the My Day of Stable 0.5.72, photographed at four widths, in
  both themes, on and off shift. It is what employees see before this update.
- `src/welcome/reveal/poster.ts` bends that picture around a roller with WebGL. Without
  WebGL the page slides off. Reduced motion fades it.
- Any key or click hurries the page away, and Skip ends the building and the
  ending. The corner can be pulled by hand once it is up.
- The check opens one part at a time. "Leave it as it was" undoes that part.
  Agreement is shown, not asked for again. Only new hours mention a review.
- Here it plays on every load. What's new in the Work OS menu plays it again.

## Admin reveal

For someone whose app opens in Administration. The Overview of Stable 0.5.72 is
folded and put in the folder from the new Overview's own artwork. "Open
Overview" lands that folder and the green desk on the real Needs attention card.
"See what moved" lists six old parts and points at each one's new place. In the
address, `step=ready` is that list, `connect` the old page and `myday` the end.

Which reveal plays follows the page the app is about to open on, not the
person's role. `src/welcome/launch.ts` holds the rule: once for each view, only on a plain
opening, never on a refresh or from a reminder's link. An administrator who
later switches to My Day and starts the app there gets that reveal then.

- `src/welcome/desk/score.ts` is the whole movement as functions of time and window size.
  `Desk.tsx` draws it, so skipping, hurrying and resizing need no special cases.
- The new Overview is the real one with sample data, in a same-origin frame. The
  ending measures `.dp-lead`, `.dp-print` and `.dp-team` there. If those names
  change, change `Desk.tsx` and `moves.ts` too.
- `src/welcome/old/overview/` holds the old page at four widths in both themes. The "Before"
  cut-outs in `moves.ts` are positions on the 1280 picture.
- If Overview is slow, the scene plays anyway and the button waits for it.
- Here it plays on every load. What's new in the Work OS menu plays it again.

A production version also needs: a record of which views a person has been
welcomed to; the start-up rule from https://github.com/WrazyAI/work-os/pull/394;
and the real Overview in place of the frame.
