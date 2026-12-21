# Onboarding studio

Three interactive directions for the companion's first run. This is design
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

The **Prototype** button in the title bar changes the person, screen, theme,
motion and simulated failures. The same settings work in the address:

- `step`: `connect`, `you`, `work`, `week`, `privacy`, `ready`, `myday`
- `persona`: `new`, `returning`, `missing`, `long`, `flexible`
- `at` (connect only): `waiting`, `slow`, `failed`, `connected`
- `auth`: `browser`, `expired`, `mismatch`, `offline`, `slow`
- `save`: `conflict`, `offline`; `submit`: `fail`
- `theme`: `light`, `dark`; `motion`: `reduced`; `text`: `medium`

## Simulated

Sign-in, the browser page, autosave, conflicts, submission and attendance.
There are no API calls. Progress lives in `sessionStorage` under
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
| Week | `WorkArrangementFields.tsx` | None |
| Privacy | `Onboarding.tsx` | None. Keep the wording verbatim |
| Done | Paper Trail My Day | Assembly's model must follow My Day's layout |
