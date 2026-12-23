# Onboarding studio

Four interactive directions for the companion's first run. This is design
exploration. Nothing here is imported by the app or included in its build.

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

The **Prototype** button in the title bar changes the person, screen, theme,
motion and simulated failures. The same settings work in the address:

- `step`: `connect`, `you`, `work`, `week`, `privacy`, `ready`, `myday`
- `persona`: `new`, `returning`, `missing`, `long`, `flexible`
- `at` (connect only): `waiting`, `slow`, `failed`, `connected`
- `auth`: `browser`, `expired`, `mismatch`, `offline`, `slow`
- `save`: `conflict`, `offline`; `submit`: `fail`
- `suggest` (Assembly 2.0 only): `slow`, `fail`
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
  `assembly2.css`, and `titleBar.test.ts` fails if they stop matching the app.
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
