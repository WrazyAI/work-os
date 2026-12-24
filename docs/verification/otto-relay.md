# Otto Relay redesign

Production implementation of the approved prototype direction A, Relay, in the
in-app panel, the floating window, and Administration in both. Prototype and
reference screens stay in the draft prototype pull request.

## Space reclaimed

Same window size for each pair, measured in Chromium.

| Window | Content starts at | Content height |
|---|---|---|
| In-app 480×680, prototype | 142px | 468px |
| In-app 480×680, this change | 61px | 546px (+78px, 17%) |
| Floating 400×620, prototype | 122px | 434px |
| Floating 400×620, this change | 57px | 494px (+60px, 14%) |

![Header space](otto-relay/header-space.webp)

## Gallery

![Before and after](otto-relay/before-after.webp)

![In-app panel](otto-relay/in-app.webp)

![Floating window](otto-relay/floating.webp)

![Speech bubbles](otto-relay/bubbles.webp)

## Functionality kept

| Area | Kept | How it was checked |
|---|---|---|
| In-app chat | Open, close, Escape, focus return, tabs, new chat, retained thread, commands, composer, voice, focus editor | Signed-in app over intercepted replies at 1440, 1024 and 390px |
| Floating chat | The same chat, view switch, open tasks, drag and hide controls | Signed-in window over intercepted replies at 400×620 |
| Approvals | Nothing is sent before the last choice; each choice is sent once; skips are recorded as skips; failures are named | Recorded every request during a three-step review with one refusal |
| Tool results | Lookups, task selection, batches, navigation, recovery, partial and unconfirmed results | Preview routes, render tests |
| Recaps | Review, correct, listen, evidence, filters, history, full-record link | Signed-in app and window over intercepted replies: one versioned decision per confirm or correction; render and interaction tests |
| Administration | Typed reads, single and grouped confirmation, refresh status, inbox, recap reading, focus return | Preview routes, render tests |
| Prompts | Check-in, planning, end of day, recap, queue, next steps, arrivals; dismissal and quiet periods | Twelve bubble states; snooze run through a full expiry with a controlled clock |
| Window | Position kept, edges, second monitor, 150% scale, drag, panel open and close | Simulated Tauri window calls |

There is no history button. Each person has one retained conversation, so there
is no list to open.

## Behavior that changed

- The end of the first snooze marked a check-in missed. It now returns once.
- The in-app chat offered the manual update picker beneath an answer Otto had
  already given, which could record one update twice. It now appears only when
  Otto could not answer.
- A failed send in the floating window offers `Try again` and plain wording.
- Escape closes the floating window. Arrow keys on the tabs keep focus there.
- The administrator's thread follows new answers and restores its place.

## Limits

- Not run in an installed Windows or Mac build. This machine has no WebKit
  development package, so the desktop shell cannot be built here. Resizing and
  moving the native window are two calls, so a one-frame flicker is possible and
  needs a look on Windows.
- Server replies were intercepted. No live workspace or model was used.
- Voice recording and playback used preview states, not a microphone.
