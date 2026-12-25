# In-app chat and shared tool cards

**Use when:** Changing the in-app launcher, chat sheet, tool cards, approval reviews, or message chronology.

**Owns:** The common chat language and bounded in-app conversation surface.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing task selection visuals: [Selection, hover, and focus](../patterns/task-rows.md#selection-hover-and-focus).
- Changing completion approvals: [Parent and subtask completion](../patterns/task-rows.md#parent-and-subtask-completion).
- Changing floating chat or view switching: [Floating companion, Otto, and assets](floating-companion.md).
- Changing microphone capture or hold-to-talk: [Voice input](voice.md).
- Changing the focus tab goal card: [Planning, focus, and suggested goals](planning-and-focus.md).
- Changing recap presentation: [Activity interval reviews](recaps.md).
- Changing admin tools: [Admin Otto tools and decisions](../admin/otto.md).

**Implementation starting points:** [WorkOsChat.tsx](../../../desktop/work-os-companion/src/WorkOsChat.tsx), [ConversationSurface.tsx](../../../desktop/work-os-companion/src/chat/ConversationSurface.tsx), [ToolApprovalCard.tsx](../../../desktop/work-os-companion/src/ToolApprovalCard.tsx).

Tool artifacts and chat are one language, Relay, in the in-app and floating
surfaces and for employees and administrators. Its tokens live in
[relay.css](../../../desktop/work-os-companion/src/chat/relay.css).

## Relay

Three forms carry meaning. Do not use one for another's job.

- **History is written on the paper.** Lookups, results, receipts, and recaps
  are ruled rows without a box, led by one plain line such as `Checked 6 tasks`
  that opens for detail.
- **A decision is a slip.** Only something waiting for the person's choice gets
  a border: the change, who and what it affects, before and after values, then
  the actions below a dashed rule.
- **Lime is Otto speaking up.** The header, his prompts, and a confirmed check.
  A lime check means the server recorded the change. Finished thinking, waiting,
  skipped, and unconfirmed states never use it.

Outgoing messages are cobalt, incoming ones soft neutral. Status is a coloured
word, not a chip. Lime keeps its ink text in both themes; the paper turns
neutral charcoal in dark mode.

## The header

Every Otto surface has one header row, `OttoBar`: 60px in the app, 56px in the
floating window. It holds Otto and his context, the two tabs, and the actions.
Never add a second row beneath it; content starts directly under the header.
When space runs out the wave fades first, then the name leaves the screen but
stays for assistive technology. The tabs and every action always remain. Each
person has one retained conversation, so there is no history button.

Left and Right move between the tabs, Home and End jump, and focus stays on the
tab. The header drags the floating window; its controls do not.

## Tool-call surface frame

Do not nest a bordered card for every row. Task selection, approval, action
results, batch review, navigation, thinking, and tool-call variants share the
same spacing, focus, and receipt language while keeping their distinct approval
contracts.

Every wait in both chats uses one working line: Otto's thinking mark, the active
label, the elapsed time, and a disclosure with the current step and the steps
already done. It carries the request (`Sending your update`), the interpretation
(`Thinking`), and task loading, and settles into one quiet, single-line
`Thought for 0.8s` footnote whose trace stays available.

Tool surfaces must preserve:

- explicit approval before mutations;
- truthful queued/recorded/failed/skipped states;
- per-item results for batches;
- internal scroll for long task lists;
- clipped task and subtask titles that reveal on the row's hover or focus ([task rows and readable overflow](../patterns/task-rows.md#clipped-text));
- keyboard reachability and visible focus;
- reduced-motion behavior;
- copy controls in a strip of their own beneath the turn, always reserved, never
  laid over a bubble, a card or the next turn.

An approval batch is reviewed one action at a time. The card's top edge carries
the batch progress rule, the header names the action with its position (`N of
M`), and the footer keeps the quiet step arrows beside the two decisions on one
compact row at every width — content-sized decisions that wrap beneath the
arrows only when the card is genuinely too narrow — so nothing in the card
reads heavier than the action being decided.

## In-app launcher and sheet

The closed in-app state is a compact Otto launcher fixed to the lower-right
viewport corner and outside page flow. It never leaves an empty input shell
behind or consumes task-list space.

In a window under 900px wide or 760px tall the launcher is a 48px round button
showing Otto alone. Its wording moves to the accessible name and tooltip, and an
orange dot (with "Update due" in the name) replaces the written cue. Every page
with a launcher ends with `--dock-clearance` of padding, the launcher's height
and inset plus 16px, so the last row always scrolls clear of it. Size the
launcher through `--launcher-size` and `--launcher-inset`; notifications read
the same values to stay above it.

The open state is a bounded paper sheet, approximately 480px wide and 680px
tall at desktop, with safe insets on narrow screens. Header, thread, and
auto-growing composer are one coherent surface. The composer row carries only
the add menu, the field, and the send/record control; today's focus has its own
editor rather than a third control in the row, and the placeholder
fits on one line at the sheet's width. The thread is the only scrolling
region on the chat tab. The sheet closes on Escape and returns focus to the
launcher; the floating window does the same and returns focus to Otto.

## Following the conversation

Sending always returns the reader to the newest exchange. An answer moves only a
reader who was still there; anyone reading further up stays put. When an
administrator's answer is taller than the window, the question sits at the top
so the answer is read from its first line. Leaving for Recaps and coming back
restores the place. `Jump to latest` appears above the composer whenever the
reader is away from the end.

A message that could not be sent says why in plain words. In the floating window
it offers `Try again`, which replaces the failed attempt instead of repeating the
message. In the app the person can name the update type by hand, and only then:
the picker never appears beneath an answer Otto already gave.

## Message times and session dividers

Both chat surfaces state when a reply arrived. Hovering or focusing an agent
turn reveals its local 12-hour clock time at the right edge of the reveal row,
after `Copy` and any destination action, so the row reads `Copy`, action, time.
Employee bubbles reveal no hover time; their sent time is the session divider's
job. A turn with no recorded timestamp shows no time and is never assigned one.

A centered divider labels the conversation's opening employee message and every
employee message that follows the previous turn by more than twenty minutes.
The label is the relative day plus the local 12-hour time — `Today 5:48 PM`,
`Yesterday 9:03 AM`, `Wednesday 9:03 PM`, `September 30, 5:48 PM` — derived
from the same recorded timestamps the turns persist. Dividers live in the
thread (not hover- or motion-driven) and stay for the life of the conversation;
clearing the chat clears them. Both surfaces render the shared conversation, so
the dock and the floating window always agree.
