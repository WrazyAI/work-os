# First run and setup

**Use when:** Changing sign-in, either setup, its steps, its ending, or what happens when part of it breaks.

**Owns:** First-run composition, copy, saving, custom-role suggestions, setting up Administration, the hand-off to My Day or Overview, and motion.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing workspace choice or device connection: [Workspace identity and device connection](workspace-identity.md).
- Changing profile or arrangement setup: [Profile, connected accounts, and work arrangements](profile-and-schedule.md).
- Changing first-login theme sequencing: [Appearance and first-login theme choice](appearance.md).
- Changing what plays over the page at start-up: [Start-up](startup.md).

**Implementation starting points:** [FirstRun.tsx](../../../desktop/work-os-companion/src/welcome/FirstRun.tsx), [useFirstRunGate.ts](../../../desktop/work-os-companion/src/welcome/useFirstRunGate.ts), [useFirstRun.ts](../../../desktop/work-os-companion/src/welcome/useFirstRun.ts), [firstRunDraft.ts](../../../desktop/work-os-companion/src/welcome/firstRunDraft.ts), [Assembly2.tsx](../../../desktop/work-os-companion/src/welcome/assembly2/Assembly2.tsx), [Still.tsx](../../../desktop/work-os-companion/src/welcome/assembly2/Still.tsx) (the same pages standing still), [Desk.tsx](../../../desktop/work-os-companion/src/welcome/desk/Desk.tsx) and [useDeskSetup.ts](../../../desktop/work-os-companion/src/welcome/desk/useDeskSetup.ts) (Administration), [OnboardingSetupModal.tsx](../../../src/modules/work-os/employee/OnboardingSetupModal.tsx).

## The scene

Signing in and setting up are one scene. My Day is a blueprint on a table, and
the person and Otto put four parts into it: name tag, work, week and privacy.
The finished board then becomes the real My Day.

- **One scene, one gate.** `useFirstRunGate` puts it up wherever someone has to
  sign in or set up, and keeps it up through the loading in between, so the
  start-up cards don't return halfway. It covers the page and never the title
  bar, which offers only Diagnostics and Quit until setup ends. Nothing else opens by itself
  while it is up.
- **Before connecting.** "Some assembly required." to someone new, "Welcome
  back." on a computer that has opened a workspace before, and "Came loose."
  with the reason when a session ended. Waiting, slow, stopped and each kind of
  failure say what happened and what to do next. A sign-in link can be copied
  when the browser doesn't open.
- **Someone already set up** only signs in. The scene fades to their page.
- **Four pages.** Each asks only what is missing or theirs to choose, can be
  taken in any order, and has an ordinary control for everything that can be
  dragged. Workspace facts are shown, not asked. Hours are always "a proposal"
  an administrator reviews. Breaks appear only where Worktivity isn't the record.
- **Agreement.** Policy wording comes from the server unchanged. The box is never
  ticked for anyone, and an agreement is sent only with the finished setup.
- **The ending.** "Open My Day" waits for the real page before it plays. Any key
  or click ends it, and focus lands on the page. An administrator whose app opens
  on Administration ends on Overview instead (below).

## Saving

- Nothing is written until an answer changes or a page is finished. Drafts are
  sent 700ms after the last change, one at a time. Half an answer (hours without
  an end, a role without a name) is left out so the rest is still kept.
- The draft remembers the first unfinished page. Coming back opens it.
- Offline, failed and changed elsewhere are different states with different
  words. "Load latest" is the only thing that replaces what someone typed.
- A finished setup whose reply was lost is looked up before it is called failed.

## A role described by hand

"Something else" asks `POST /api/work-os/me/onboarding/suggest` for six
specialties, then for daily details from the ones picked. Only the description
and the picks are sent. What someone picked, typed or removed survives a new
suggestion. If nothing comes, their own words become the list, so no page waits
on the service. A server that doesn't offer this (`catalog.customSpecialties`)
gets the description alone.

## Motion

The board, parts and Otto are moved by `stage.ts`. Answers never wait for them.
Otto's corner is the app's own launcher (`LauncherFace`), never a redrawn copy, and
`geometry.ts` holds its measured size and place. Change both together. In a small
window the page's launcher is a 48px button while the scene still shows the full
one; the page covers the whole card as it lands.
Reduced motion places everything at once and fades to My Day.

## Setting up Administration

An administrator's app opens on Administration, so that is what they set up
first. It follows signing in directly: the lime floor covers the table, Overview's
folder lands on it, and Otto looks out from behind. Their own workday is set up
when they first open My Day. Never make them do that first.

- **Who gets it.** An account with no Administration page marked as opened, that
  didn't know the look before the redesign (`newToAdministration` in
  `launch.ts`). Finishing or leaving marks `welcome_overview`, so it holds on
  every computer. Someone who leaves halfway comes back to the same page.
- **Three pages, in this order.** Who's on the team, who manages whom, and what
  should be recorded. Nothing else can work without the first two, and the third
  has to be known before people agree to it.
- **Nothing is required.** "Go to Overview" is on the first screen and every page
  can be passed. Each change is sent as it is made, one at a time, to the same
  routes Settings uses, so there is no draft and nothing to submit.
- **Say what the server enforces.** Someone needs an account before they can be
  added. A team's manager sees that team only if their own role is Manager, so
  the page says so and offers to change it. Never promise an invitation.
- **The ending.** The folder has filled as pages were passed. "Still to do" lists
  what the readiness check found, and the same folder becomes Overview's own.
- It shares `Desk.tsx`, `score.ts` and the page furniture with the redesign
  welcome and setup. Never copy them.

## When part of it breaks

There is one setup. Never keep a second set of screens for it: they go out of
date unseen, and nobody checks them.

- **It is part of the app,** not loaded afterwards, so there is no wait to time out.
- **The answers live above the drawing.** If the drawing can't start, or its
  motion stops at any point, the same pages carry on standing still, on the same
  step, with everything typed still there. This is also how a window with no
  title bar of its own works.
- **A page that breaks** says so in the scene, with `Try again` and `Sign out`.
  Nothing in Administration's setup is required, so there it also offers
  `Go to Overview`, which counts as leaving it: the kept page is forgotten and it
  doesn't come back.
- **Nothing behind it can be reached,** stopped or not. The page is inert, and
  notification cards wait until the scene has gone, with their full time left.
- **Motion runs outside React,** so every frame, timer and pointer handler reports
  its own errors (`broken`, `guarded`). A new one must too.
- **Offline, refused and not loaded** are said on the page they concern, and what
  was typed stays.

## Looking at it

In a development build, `/?scenario=first_launch` plays the whole setup and
`/?admin-shell&scenario=admin_setup` plays Administration's. Add
`&window-chrome` for the title bar. Any preset in the scenario debugger works
the same way. None of them signs in, saves or completes anything.

## Text size

The board is My Day drawn at its real size, so it follows the text size setting
as well as the window. `geometry.ts` holds both sets of measurements. Measure
both again when My Day's title, day panel or focus card changes.
