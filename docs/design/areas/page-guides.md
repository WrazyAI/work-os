# Page guides and workspace tour

**Use when:** Changing first-visit guides, replay, guide films, chapters, opt-out, or the tour.

**Owns:** Guide presentation and recorded-interface film contracts for employee and admin pages.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing film generation, manifests, loading, or budgets: [Shared seams and performance budgets](../implementation.md).
- Changing guide preferences or the filmed settings layout: [Settings categories and layout](settings.md).

**Implementation starting points:** [PageGuide.tsx](../../../desktop/work-os-companion/src/PageGuide.tsx), [usePageGuides.ts](../../../desktop/work-os-companion/src/usePageGuides.ts).

Every primary workspace page carries exactly one guide: My Day, Tasks, EOD
Review, Insights, and Settings. A hidden destination (Evidence) has none, and
there is never more than one guide per page.

- **Paused** — `GUIDES_PAUSED` in `guideState.ts` keeps every guide from opening
  by itself and withholds the tour invitation until the films are re-shot for
  Paper Trail. The `?` and `Replay the full tour` still work, and no first visit
  or saved choice is spent. Turn it off in the change that ships the new films.
- **First visit** — the guide opens once after a short beat, once flags are
  known. Dismissing it through `Got it`, close, backdrop, or Escape marks it
  seen for the account (`work_org_members.ui_state` through
  `/api/work-os/me/guides`), so it never auto-opens again on any device. A
  visit that is skipped because another
  overlay owns the screen, because onboarding is incomplete, or because flags
  could not be loaded is not marked seen and is re-evaluated on the next visit.
- **Any time** — one small icon-only `?` beside the page title in the masthead
  (accessible name `How <page> works`) reopens the guide for the page on
  screen. Reopening by hand does not consume an unseen guide; acknowledgement
  happens on dismissal.
- **The film** — one short clip per numbered step, of the real app. **Pilot:** My
  Day follows the rules below; the other guides still carry the earlier 1000×500,
  30fps clips from `scripts/shoot-guide-films.mjs`, shown whole inside the new
  frame until they are re-shot.
  - `scripts/shoot-guides.mjs` films the sample day in `vite.guides.config.ts` from
    the shots in `scripts/guides/shots.mjs`: 1600×900 at 60fps, H.264 MP4.
  - One idea per clip, three to five seconds, ending on the result.
  - Every click and keystroke is real input on a real control. The page's clock,
    timers and animations advance exactly one frame per picture, so the app's own
    motion plays at its true speed. Never still it, and never stage a state the
    app cannot reach.
  - Each step has a first frame and a `still`, the frame that best shows the step.
  - `src/guideFilms.ts` takes its lengths from the takes. Tests check one clip per
    step, the files, and matching titles; watch a clip again when its step or the
    controls in it change.
- **The sheet** — one [paper sheet](../patterns/paper-sheets.md) for the page guide
  and the tour (`GuideSheet`): title and one line, the 16:9 film, the steps in a
  row, one `Got it`. The film gives up width before the steps or the button leave a
  short window. In small windows the titles stay in a row and only the current step
  keeps its sentence.
  - It plays straight through. A step's line fills while its clip runs, and the end
    of a clip starts the next, which is already loading. The last frame stays.
  - Choosing a step plays it, again if it is already showing. Left and Right move
    between steps. Hovering never plays anything.
  - The film is hidden from assistive technology: the steps say it all in words.
  - The footer offers the tour, the opt-out, or a note about automatic guides.
- **The tour** — `GuideTour` plays all five films as one pass, started either by
  the first guide a new workspace shows (`Show me the whole workspace`) or by
  `Replay the full tour` in Settings. Choosing a page in its rail navigates the
  real application to that page, so the walk is through the product rather than a
  carousel laid over it, and closing it leaves the employee on the last page it
  showed. It never changes page on its own; within a page its chapters advance as
  the page guide's do.
- **Dismissal** — Escape, backdrop press, and the close control dismiss it. Focus
  lands inside on open and returns to the `?` after.
- **Reduced motion** — nothing plays. The still frame stands in for the clip,
  every chapter stays selectable, and one control plays a chapter on request.
  Labels, order, and copy are unchanged.
- **Opt-out** — Settings → Page guides switches automatic guides; the modal's
  quiet action writes the same account flag. The `?` keeps working either way,
  and the tour stays available from Settings whatever the flag says.
- **Administration** — the seven administration sections carry the same guide
  contract with their own keys (`admin_overview` … `admin_settings`): one
  first-visit pass per section, the `?` beside the section title replays it,
  and the first
  administration guide offers the workspace tour, which walks the seven
  sections in order and moves the real workspace. Every administration page is
  filmed like the employee pages — shot through the admin-shell fixtures boot —
  so all twelve guides play film; the modal, flags, and opt-out are shared,
  never a second copy, and the administration Settings page carries the same
  Page guides group — the automatic-guides switch and `Replay the full tour`,
  which walks the administration workspace.

## Reduced-motion film behavior

The guide film answers to the same rule, which for video means not playing it at
all: under reduced motion the still frame stands in, every chapter stays
selectable, and one control plays a chapter on request. Film never autoplays on
its own outside a guide the employee opened, and no clip ever loops.
