# Mascot break clock — 2026-12-07

## Outcome

The existing `paused` workday maps to the `rest` pose. That pose now keeps its
closed-eye face and displays a static yellow clock. Only the `sleep` pose shows
the existing blue sleep marks. The accessible break label is `On break`.

The clock is part of the configured Studio Otto SVG renderer, carries no new
timer or event handler, and is omitted from compact head marks. Agent activity,
attention priority, attendance transitions, elapsed-time calculations, window
geometry, and the admin outfit retain their existing behavior.

Base: `f0fe477b7a0d95c3054ea69ef5bb8294b69334f2` on Work OS `main`.
Branch: `codex/mascot-break-clock`.

## Verification

- Focused companion checks: 7 files, 205 tests passed.
- Full companion Vitest: 256 files, 2,245 tests passed.
- Companion TypeScript check and Vite production build passed. Existing bundle
  size and mixed-import warnings remain.
- `npm run work-os:typecheck` passed.
- `node --import tsx --test test/work-os-companion-mascot.test.mts` passed.
- ESLint passed for the changed production TypeScript with `--no-ignore`
  (the root configuration otherwise excludes the desktop directory).
- `git diff --check` passed.

Playwright rendered the actual floating `AvatarApp` using its existing
token-free DEV shift-progress fixture and presentation scenario bridge. The
clocked-out screenshot used the expired-EOD fixture with no open-shift pill.
No attendance records or live accounts were modified.

| Mascot size | Theme | Viewport | Motion | Clock width | Result |
| --- | --- | --- | --- | --- | --- |
| Small | Dark | 1280px | Normal | 13.5px | Pass |
| Small | Dark | 390px | Reduced | 13.5px | Pass |
| Small | Light | 1280px | Normal | 13.5px | Pass |
| Small | Light | 390px | Reduced | 13.5px | Pass |
| Large | Dark | 1280px | Normal | 21.8px | Pass |
| Large | Dark | 390px | Reduced | 21.8px | Pass |
| Large | Light | 1280px | Normal | 21.8px | Pass |
| Large | Light | 390px | Reduced | 21.8px | Pass |

Every case verified the closed-eye glyph, the exclusive clock/sleep indicators,
the accessible break label, zero clock animations, `pointer-events: none`,
placement inside the orb and above the timer, no horizontal overflow, and the
sequence paused → active → off-shift → paused. Keyboard Enter opened the
companion from its focused orb. No page errors occurred. Dark and light
screenshots were visually inspected at both mascot sizes.

## Review and release boundaries

The CodeRabbit CLI installed successfully, but `coderabbit auth login --agent`
returned `environment_unsupported`: browser login is unavailable in this
environment. CodeRabbit review is requested through the repository's automatic
PR integration instead. TestSprite is not installed in this environment.

The GitHub CLI has no authenticated host, so the release-status script could
not run. The connected GitHub API verified published Nightly `0.5.58` at the
exact base commit above. This change appends one outcome after that release;
it does not change versions or publish an installer.

The browser checks cover the shared UI and existing DEV state bridge. An
installed Windows/macOS build and live break mutations were not exercised.
The full server suite remains a pre-merge gate under `AGENTS.md`.
