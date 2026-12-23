# Otto character upgrade: look, motion, and moments

**Status:** direction approved 2026-12-23 ("Quietly alive"; all suggestions
accepted; improve his appearance and keep him cartoonish). One open choice: the
look. This document specifies look C; choosing A or B changes only the paint
values in "Look".

**Ledger:** `0b37733d-ed85-44c7-9c98-1b9404ac4e31` ·
**Study:** [otto-looks.html](../../design/prototypes/otto-looks.html)

## Goal

Otto should look better, feel alive, and react to the moments that matter, while
staying the same simple cartoon robot: ivory monitor head, headphones, terminal
face, chest light. He must not become realistic, detailed, or three-dimensional.

## What is wrong today

- Grey gradients, hairline outlines and small features fade at his real 118px.
- Work, input and failure poses replace his eyes with a symbol.
- Each arm is one rigid piece, so a wave is a stick pointing sideways.
- `steps(5, end)` applies to each keyframe interval, not the whole cycle, so the
  intended five held drawings change on almost every frame and read as jitter.
- Poses change instantly. At rest only a blink plays, and his gaze moves about
  2px, only while the pointer is over him.
- An idle late state colours his eyes red for as long as the state lasts.

## Look

The figure stays an SVG in `StudioOtto.tsx`, in the same 160 × 180 space, behind
the same `MASCOT` configuration and `MascotRendererProps`. The October raster
atlas (`codex/otto-pet-upgrade`) is a pose reference only.

- **Shape:** wider, rounder head; short pear body; two-part arms with round
  mitts; chunky boots. Remove scanlines, seams, metal gradients and screen blur.
- **Paint (look C, paper sticker):** ink outline `#191b16`, flat ivory
  `#fffdf4`, one shadow tone, cobalt headphones, mitts and boots, and a white
  cut-out edge that keeps him readable on any wallpaper. The cobalt is decorative
  and never signals a state.
- **Alternatives:** A, soft toy (thin warm outline, gentle shading, charcoal
  parts); B, ink cartoon (heavier outline, flat colour, charcoal parts).
- **Face:** thick pill eyes in every pose. State colours keep their meaning:
  white neutral, yellow working or asking, green done, coral blocked.
- **Late:** neutral eyes plus the existing small clock. No red face.
- **Administration:** blazer, pocket square, pin and spectacles are redrawn for
  the new body and keep their existing dressing transition.

| Pose | Face | Body |
| --- | --- | --- |
| idle, focus | pill eyes, `>_` mouth | arms relaxed |
| think | eyes lowered to the pad | types with alternating hands |
| alert | wide eyes and a question mark | head tilt, one real wave |
| celebrate | curved happy eyes, smile, cheeks | arms up, two hops |
| recover | worried brows, wavy mouth | hand to face |
| rest | closed eyes, break clock | relaxed |
| sleep | closed eyes, blue Zs | head dropped, slower breath |

## Motion

- Pose changes move between targets with a short settle (about 550ms). A blink
  covers the change of face so glyphs never cross-fade.
- **Quietly alive, floating Otto only:** slow breathing (about 3.6s, at most 2%
  scale), an irregular blink, and a brief glance every 20 to 40 seconds.
  Everything else stays event-driven.
- Gaze reaches up to 6px and his head leans slightly toward the pointer while it
  is inside the companion window. He never reads the pointer elsewhere on the
  desktop. This is a deliberate privacy limit.
- The three-play attention sequence keeps its timing and snooze replay.
- Reduced motion removes all of this and keeps the final pose, face and props.
- Motion pauses while his window is hidden.

## Moments

A moment is a short, one-shot gesture layered on the resolved state. It never
changes that state. Priority: picked up, then the existing activity states, then
moments, then idle. A moment suppressed by a higher state is dropped, not queued.

| Moment | Trigger | Gesture |
| --- | --- | --- |
| Picked up | press on the drag handle, then window movement | legs dangle; lands when movement stops for 250ms |
| Noticed | hover or keyboard focus on him | small perk-up |
| Greeting | an open shift replaces no shift while the app is running | one wave |
| Recap ready | a new recap bubble appears | holds up a sheet until the bubble closes |
| Done | an existing confirmed receipt | existing celebrate pose |
| Farewell | the shift closes while the app is running | wave, then sleep |

Restored state, reconnects, workspace switches and programmatic window moves
never trigger a moment. Moments send nothing to the server and are not recorded.

## Where he appears

- **Floating:** full motion as above. His window, drag handle, bubble and
  elapsed pill keep their positions.
- **My Day:** grows from 38 × 43 to 64 × 72. Event motion only, no breathing.
- **Chat:** only the active turn's mark reacts: thinking while a reply is
  pending, a moving mouth while it streams, then still. Older marks stay static.
- **Notifications, guides, settings, onboarding:** new look, no new motion.
- **Website and film stills:** regenerate from the renderer so they match.

## Structure

- `StudioOtto.tsx` draws; `studio-otto.css` holds pose targets and motion.
- New `mascotMoments.ts`: a pure function from previous and current facts to a
  moment, plus its bounded lifecycle controller, following `mascotAttire.ts`.
- `MascotPet.tsx` applies moment, gaze and an `ambient` option that only the
  floating orb sets. `MascotMark` stays static unless `live`.
- `mascotState.ts` and `mascotRuntimeModel.ts` keep their meaning unchanged.

## Rules to amend with the change

- `docs/design/patterns/motion.md`: add a scoped exception for floating Otto's
  ambient motion.
- `docs/design/areas/floating-companion.md`: look, moments, gaze limit, late.
- `studio-otto.rive.md`: palette and state table.
- The mascot guard, renderer tests and `verify-mascot-sync.cjs` assert the old
  crop, class names and `steps(5, end)`. Update them on purpose, never loosen.

## Delivery

1. Look and rig, including Administration and exported files.
2. Pose transitions, quiet motion, gaze and reduced motion.
3. Moments, My Day and chat.

Each step lands separately and is usable alone.

## Acceptance

- Every pose is distinguishable at 118px, and the head at 24px, on light, dark
  and photographic backgrounds, in both workspaces.
- Status is never carried by colour alone.
- Moment tests cover each trigger, priority, restore, reconnect and drop rule.
- Reduced motion shows no running animation in any pose.
- Bubbles, badge, handle and pill do not overlap him in a new way, including at
  the top of a hop.
- An installed Windows Nightly is checked for transparency, dragging and idle
  CPU. If breathing adds more than one percentage point, it plays in short
  bursts instead of continuously.

## Not included

New states, sounds, a 3D or Rive asset, desktop-wide pointer tracking, user
customisation, or any change to prompts, attendance or approvals.
