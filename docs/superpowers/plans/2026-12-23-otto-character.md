# Otto Character Upgrade Implementation Plan

> **For agentic workers:** execute inline with superpowers:executing-plans. The
> tasks share the rig and its stylesheet, so they are ordered, not parallel.

**Goal:** Redraw Otto as an ink cartoon and give him smooth poses, quiet life,
and one-shot reactions.

**Architecture:** `StudioOtto` stays the only renderer and `mascotState` the only
source of state. Poses are CSS custom-property targets on a two-part arm rig, so
state changes interpolate without JavaScript. `mascotMoments` is a pure layer
above the resolved pose.

**Tech stack:** React 19, SVG, CSS, Vitest, Playwright. No new dependency.

**Spec:** `../specs/2026-12-23-otto-character-design.md`

## Global constraints

- No timers, network or animation runtime in `StudioOtto.tsx`.
- Keep these class names; the website and guards use them: `studio-rig`,
  `studio-head`, `studio-chassis`, `studio-arm`, `studio-arm-left`,
  `studio-arm-right`, `studio-eye`, `studio-gaze`, `studio-face`,
  `studio-terminal-*`, `studio-cursor`, `studio-taskpad`, `studio-admin-*`.
- Reduced motion shows the final pose with no running animation.
- Only the floating orb sets `ambient`.
- Moments never change resolved state, send data, or replay restored state.

## Task 1: Look and rig

**Files:** `StudioOtto.tsx`, `studio-otto.css`, `studioOttoPalette.ts`,
`mascotTypes.ts`, `scripts/export-studio-otto.mjs`, exported SVGs in the
companion, website and tutorial film, `DaylightOtto.tsx` and its stylesheet,
onboarding-study arm anchors, and the renderer guards.

- [ ] Change the guards first: eyes in every waking pose, two-part arms, no
      gradients or filters, neutral late palette, new head crop. Watch them fail.
- [ ] Redraw the figure, Administration outfit, clock, Zs and late badge.
- [ ] Export the static files and copy them to the website and film folders.
- [ ] Render every pose, crop and workspace at 118, 40 and 24px.

## Task 2: Motion

**Files:** `studio-otto.css`, `MascotPet.tsx`, `mascotGaze.ts`, `avatar.css`.

**Produces:** `mascotGaze(point, box): { x, y, lean }`, and the `MascotPet`
option `ambient?: boolean`.

- [ ] Test the gaze bounds (6px, 5px, 3.5deg), the centre, and an empty box.
- [ ] Add pose transitions, breathing, blink, glance, and the hidden-window pause.
- [ ] Update the attention, celebration and recovery guards on purpose.

## Task 3: Moments, My Day and chat

**Files:** `mascotMoments.ts`, `useMascotMoment.ts`, `MascotPet.tsx`,
`AvatarApp.tsx`, `mascot-runtime.css`, `styles/dashboard.css`, `ChatTurn.tsx`,
`MascotMark.tsx`, `AvatarThinking.tsx`, `OttoPreview.tsx`.

**Produces:**

- `type MascotMoment = "lift" | "greet" | "farewell" | "recap"`
- `shiftEdge(previous, next): "greet" | "farewell" | null`
- `resolveMascotMoment({ lifted, pose, edge, recap }): MascotMoment | null`
- `createLiftController(onChange): { arm(), moved(), release(), dispose() }`
- `useMascotMoment(input): { moment, lift }`

- [ ] Test each edge, scope change, reconnect, priority and drag timing first.
- [ ] Wire the floating orb. Release the lift before the edge-snap moves him.
- [ ] Enlarge My Day's Otto. Animate only the live chat mark.

## Task 4: Verify and record

- [ ] Amend the motion and floating-companion guides and the renderer notes.
- [ ] Update `verify-mascot-sync.cjs` and run it in a browser.
- [ ] Rendered checks: floating, bubbles, My Day, chat, Administration, website,
      light and dark, narrow, reduced motion. Measure idle cost.
- [ ] Typechecks, companion suite, root suite, companion build, CodeRabbit.
- [ ] Changelog and release-queue record, commit and push.
