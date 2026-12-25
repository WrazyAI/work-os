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

- **First visit** — the guide opens once after a short beat, once flags are
  known. Dismissing it through `Got it`, close, backdrop, or Escape marks it
  seen for the account (`work_org_members.ui_state` through
  `/api/work-os/me/guides`), so it never auto-opens again on any device. A
  visit that is skipped because another
  overlay owns the screen, because onboarding is incomplete, or because flags
  could not be loaded is not marked seen and is re-evaluated on the next visit.
- **Any time** — one small icon-only `?` beside the page title, or with the
  header buttons in Settings
  (accessible name `How <page> works`) reopens the guide for the page on
  screen. Reopening by hand does not consume an unseen guide; acknowledgement
  happens on dismissal.
- **The film** — one short clip per numbered step, of the real app.
  - `scripts/shoot-guides.mjs` films the shots in `scripts/guides/shots.mjs` at
    1600×900 and 60fps, H.264 MP4. Employee pages use the sample day in
    `vite.guides.config.ts`; administration pages use the scripted previews, where
    approving and filtering really work.
    The sample day saves and sends like a connected app, and the scenario notice is
    left out.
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
- **During setup or a welcome** — no guide shows. One that is due opens once the
  scene has ended and the page is theirs.
- **The tour** — `GuideTour` plays all five films as one pass, started either by
  the first guide a new workspace shows (`Show me the whole workspace`) or by
  `Replay the full tour` in Settings. Choosing a page in its rail navigates the
  real application to that page, so the walk is through the product rather than a
  carousel laid over it, and closing it leaves the employee on the last page it
  showed. It never changes page on its own; within a page its chapters advance as
  the page guide's do.
  A page the tour has shown counts as seen, so its guide does not open again on
  the next visit. Pages it did not reach still open theirs.
- **Dismissal** — Escape, backdrop press, and the close control dismiss it. Focus
  lands inside on open and returns to the `?` after.
- **Reduced motion** — nothing plays. The still frame stands in for the clip,
  every chapter stays selectable, and one control plays a chapter on request.
  Labels, order, and copy are unchanged.
- **Opt-out** — Settings → Page guides switches automatic guides; the modal's
  quiet action writes the same account flag. The `?` keeps working either way,
  and the tour stays available from Settings whatever the flag says.
- **Administration** — the eight administration sections, Payroll included, carry
  the same guides under their own keys (`admin_overview` … `admin_settings`). The
  first one offers the administration tour, which walks the sections in order and
  moves the real workspace. The sheet, flags and opt-out are shared, never a
  second copy, and Settings there has the same Page guides page.

## Reduced-motion film behavior

The guide film answers to the same rule, which for video means not playing it at
all: under reduced motion the still frame stands in, every chapter stays
selectable, and one control plays a chapter on request. Film never autoplays on
its own outside a guide the employee opened, and no clip ever loops.
