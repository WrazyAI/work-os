# Startup and the local vault gate

**Use when:** Changing launch loading, vault open/failure/retry/reset, the crash screen, or the ready-content handoff.

**Owns:** Truthful boot phases, bounded recovery actions, Paper Trail motion, and the one-time redesign welcomes.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing shared mascot artwork: [Floating companion, Otto, and assets](floating-companion.md).
- Changing loading or handoff motion: [Motion and reduced motion](../patterns/motion.md).

**Implementation starting points:** [LoadingUi.tsx](../../../desktop/work-os-companion/src/LoadingUi.tsx), [BootHandoff.tsx](../../../desktop/work-os-companion/src/BootHandoff.tsx), [bootReveal.ts](../../../desktop/work-os-companion/src/bootReveal.ts), [vaultGate.ts](../../../desktop/work-os-companion/src/vaultGate.ts).

The companion keeps this device's session, queued updates, and cached workday in
an encrypted local vault, and the vault's key lives in the OS credential store.
That read can wait on a system dialog — on macOS an in-place update changes the
app's ad-hoc signature, so the saved Keychain item no longer matches the new
build — so the gate that holds every screen until the vault opens always settles:

| Gate state | Surface |
|---|---|
| Opening | Loading screen: three printed cards, WrazyOS, the real stage line, three pulsing dots, no recovery controls |
| Opened | The workspace, or whatever screen the workspace itself requires next |
| Failed | [Stop screen](#when-work-os-stops): the bounded reason as its explanation, `Try again`, and `Start fresh on this device` for an unreadable stored key, a confirmed `BadFileKey` decryption failure, or a host-reported lost open |

The opening screen is one persistent overlay across the vault and day-read
phases — only the stage line changes between them. It exits through the
Paper Trail transition below once the next surface holds real content,
never on a timer.

The gate never offers an action it cannot honor. An offline bypass appears only
on surfaces that can actually run offline; `Start fresh` arms on the first click
and runs on the second, because it discards this device's local data, and its
hint names what is replaced and what stays. A retry retires the previous attempt,
so an answer that arrives late — a system dialog the employee finally allowed —
can never jump past the screen in front of them. A failed gate is a boot phase of
its own (`boot:vault_failed`), so a launch that stopped before the workspace is
never reported as a crash, and the packaged-Mac startup gate asserts the app
reaches a phase past its loading screen.

A `BadFileKey` verdict means the available key did not decrypt the local copy,
not that the cause of the mismatch is known or that a Keychain dialog is still
pending. Its explanation names sign-out and loss of unsent queued updates;
unknown, timed-out, and transient startup errors never gain this reset option
from their generic messages. No error classification itself replaces data.

## When Work OS stops

A crash and a vault that will not open share one full-window surface,
[StopScreen.tsx](../../../desktop/work-os-companion/src/StopScreen.tsx): the
redesigned pages' paper (`#f3f1e9` light, `#232422` dark, never the older
`--canvas`) with the title bar in the same tint, a plain title, the bounded
explanation, one lime action, and quieter alternatives beside it. Focus lands on
the title, never a button, so a key already on its way presses nothing.

- **Crash.** The opening screen's three cards lie knocked over above the title.
  They topple once in 520ms and rest; reduced motion shows them already down, and
  a window shorter than 460px drops them. `Restart Work OS` is always on the screen. If the restart itself
  fails, the screen says so and adds `Quit Work OS`. The raw error sits closed
  under `What went wrong`, with copy and the logs folder; it is never also a
  pop-up. The crash removes the app's own title bar and Windows has no other, so
  this screen draws one. It imports everything it needs up front, because code
  that never arrived may be the cause.
- **Vault.** A diagnosis, so no cards: the page is set left and lists the saved
  key, this device's data, and work already sent, in the order the app opens them.
  Each row reports only what the failure proves (`vaultChecks`); a step nothing
  answered for says so. The reset rules above apply unchanged, and the line under the
  buttons says what a reset deletes and what stays.
- **Small windows.** The floating companion and the debugger show a compact note
  with `Reload window` instead. No pop-up: it would cover the note.

## Paper Trail

The Schedule, Focus and Tasks cards open once over the current theme's canvas.
The app caption is hidden until the overlay leaves. Its reserved height keeps the dashboard in place.
Only the dots pulse during a long wait. Changing the stage line preserves the deck.
The moment the next surface is ready, mount it and make the overlay
non-interactive. Start the 460ms lift once frames arrive on time again, so drawing
that surface and moving the sheet never compete, and after 400ms regardless. Never
wait for the entrance to finish, and never add a minimum hold. Reduced motion keeps the cards still and
uses a 150ms fade. Cleanup timers start the lift and remove a stale overlay if
the webview misses a frame or the animation event. They never gate the workspace.

### Opening administration

Switching from the employee workspace uses the same screen with administration's
own deck: Payroll, Insights and People, titled Administration. It sits below the
title bar and under pop-up messages, because the window is already in use. It
appears only while administration's code is loading, and leaves through the same
lift. Administrators' code is fetched ahead once their workspace is ready, so
most switches go straight across. A launch that opens into administration keeps
the launch cards and changes only the stage line. Never put a Suspense fallback
here: React holds one on screen after the code has arrived.

### Where it opens

After a refresh the splash lifts onto the page and mode that were on screen,
never My Day or Overview first. Quitting and reopening starts on My Day or
Overview, in the mode last chosen, and so does closing the window to the tray
and opening it again. Closing keeps the page only when leaving it could lose
something: a setup or welcome still playing, an open panel or dialog, a changed
field, an unsent review note, work in progress, a pending approval, or audio in
use
([closeToHome.ts](../../../desktop/work-os-companion/src/closeToHome.ts)). Only a deliberate switch changes that saved
mode: a reminder that opens the other workspace does not. A refresh restores
the page and its tab, not the record, date, filter or draft. Signing out or a
crash of the main window returns to home. [lastPosition.ts](../../../desktop/work-os-companion/src/lastPosition.ts)
owns this memory; role, setup and the administration context still decide what
may open.

### When the window appears

The main window starts hidden because Windows caches its taskbar icon on first
show. Reveal it once the splash has painted, using the release channel saved
from the last launch to pick the icon, and hold the cards in their opening pose
until it is on screen. The vault stays authoritative and corrects the icon. With
no saved channel, as on a first install, reveal when the vault opens so a Nightly
never appears under the Stable icon. The host shows the window after two seconds
if neither happens. Keep icon work off the window's UI thread.

The standalone paper-trail.html preview simulates the two readiness events.
The installed app gets them only from the existing boot state.

## Redesign welcomes

Someone who used the old look is shown the new one once, over the real page this
launch opened. The page decides which, not the role: opening on Overview plays
the administrator's welcome, opening on My Day plays the employee's. An
administrator who later opens on the other page gets that one then. Code:
[welcome/](../../../desktop/work-os-companion/src/welcome).

**When one plays.** All of these hold; otherwise the page opens as usual:

- The app was opened, not refreshed, and landed on My Day or Overview with
  nothing over it. A reminder that opens a record is never interrupted.
- The account was in use before the redesign first shipped, or this computer
  last ran a build from before it (`REDESIGNED` in `launch.ts`).
- Setup was not part of this run.
- The account has not seen it. The mark is kept with the page guides, so it
  holds on every computer, and this computer keeps its own note as well.

**No flash of the page.** While the account's record or the scene's code is still
arriving, Paper Trail stays up: at most 1.5 seconds for the record
(`HOLD_LIMIT_MS`), then at most 3 for the scene, a local file that is late only
on a busy computer (`SCENE_LIMIT_MS`). Someone whose computer has a note never
waits. When the time runs out, the page opens and the next launch tries again.

**Over the page, not instead of it.** The page is mounted and loading underneath,
and `inert` until the welcome ends. The scene lies in two layers, one behind the
page and one in front, and moves the page itself between them. At the end, on
Skip, and if the scene fails, the page gets back its style, scroll and focus.
Page guides, the theme prompt and the planning prompt wait for it to finish.

**Skip** is always there and always leads straight to the page. Reduced motion
shows the same choices without the scenes between them.

**Check my setup first** (employee only) reads the person's saved answers and
saves one part at a time through the route Settings uses. It never submits setup
again and never asks for an agreement again. Working hours stay a proposal for
an administrator. If a save fails the answer is kept with `Try again`; if the
record changed elsewhere, `Load latest` reads it again.

In development, `?welcome=day` or `?welcome=overview` plays one without
recording it.
