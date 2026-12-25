# First run and setup

**Use when:** Changing sign-in, the setup scene, its steps, its ending, or what shows when it can’t load.

**Owns:** First-run composition, copy, saving, custom-role suggestions, the hand-off to My Day, and motion.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing workspace choice or device connection: [Workspace identity and device connection](workspace-identity.md).
- Changing profile or arrangement setup: [Profile, connected accounts, and work arrangements](profile-and-schedule.md).
- Changing first-login theme sequencing: [Appearance and first-login theme choice](appearance.md).
- Changing what plays over the page at start-up: [Start-up](startup.md).

**Implementation starting points:** [FirstRun.tsx](../../../desktop/work-os-companion/src/welcome/FirstRun.tsx), [useFirstRunGate.ts](../../../desktop/work-os-companion/src/welcome/useFirstRunGate.ts), [useFirstRun.ts](../../../desktop/work-os-companion/src/welcome/useFirstRun.ts), [firstRunDraft.ts](../../../desktop/work-os-companion/src/welcome/firstRunDraft.ts), [Assembly2.tsx](../../../desktop/work-os-companion/src/welcome/assembly2/Assembly2.tsx), [SetupUnavailable.tsx](../../../desktop/work-os-companion/src/app/views/SetupUnavailable.tsx) (when it can’t load), [OnboardingSetupModal.tsx](../../../src/modules/work-os/employee/OnboardingSetupModal.tsx).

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
  on Administration goes there without it.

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

## If the scene can't load

There is one setup. Never keep a second set of screens for it: they go out of
date unseen, and nobody checks them.

- **Signing in.** `ConnectScreen` takes over after three seconds: one plain paper
  sheet with no animation, the Work OS mark, one statement, any sign-in message,
  one `Connect workspace` action with a short note, and the server override
  behind Advanced settings.
- **Setting up.** `SetupUnavailable` uses the same sheet to say that setup didn't
  load, with `Try again` and `Sign out`. Saved answers stay, so trying again
  returns to the step they left. A slow computer gets fifteen seconds first, and
  setup still starts if it arrives after that. Diagnostics stays in the menu.

## Text size

The board is My Day drawn at its real size, so it follows the text size setting
as well as the window. `geometry.ts` holds both sets of measurements. Measure
both again when My Day's title, day panel or focus card changes.
