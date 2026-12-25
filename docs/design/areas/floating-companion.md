# Floating companion, Otto, and assets

**Use when:** Changing floating chat, collapsed Otto, prompt bubbles, view switching, or mascot identity.

**Owns:** Floating-window behavior, configured art, prompt dismissal, and mascot placement.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing shared chat frames or tool approvals: [In-app chat and shared tool cards](chat.md).
- Changing recap review: [Activity interval reviews](recaps.md).
- Changing next-step bubbles: [Next-step suggestions after recap approval](next-steps.md).
- Changing EOD prompt priority: [Employee EOD review](eod-review.md).
- Changing elapsed time or shift progress: [Scheduled and flexible arrangements](profile-and-schedule.md#work-arrangements-and-fixed-day-flexible-hours).
- Changing capture or hold-to-talk: [Voice input](voice.md).

**Implementation starting points:** [AvatarApp.tsx](../../../desktop/work-os-companion/src/AvatarApp.tsx), [mascot.ts](../../../desktop/work-os-companion/src/mascot.ts), [MascotMark.tsx](../../../desktop/work-os-companion/src/chat/MascotMark.tsx).

## Floating Otto chat

The floating companion uses the same [Relay header](chat.md#the-header) and the
same composer anatomy. The window remains inside the viewport, grows the
composer with the draft, and uses detached menus that cannot be clipped by a
scroll region. Minimize-to-orb and hide-window remain distinct and truthfully
named.

The thread owns scrolling, but its bottom dissolve belongs to the fixed
composer edge, not the scroll content: keep the thread fully opaque, disable
scroll anchoring while an inline task card expands, and place the short fade
outside the scroller at the composer’s top border. Task-card selection and
confirmation actions remain clear above that edge. The Tasks view is a reading
list, not a thread: entering it starts at the top, and nothing that arrives —
a recap decision, a new recap, or an appended page — moves the reader. The
chat tab alone follows the thread scroll contract.

Both chat surfaces use the configured mascot head crop through
src/chat/MascotMark.tsx. Never hardcode mascot art, the mascot name, or a
generic sparkle as agent identity. Global mascot changes belong in mascot.ts.

The mascot at the far left of either Otto header is also the one Employee /
Admin view control for an administrator. Its detached menu marks the current
view and explains an unavailable destination; the floating window follows the
main window's selected workspace and swaps to the matching real conversation.
The in-app and floating Administration surfaces render the same Admin Otto
chat engine and confirmation contract, never a second admin implementation.
View changes retain the conversation identity, drafts, and unconfirmed
previews; the Administration masthead's **Ask Otto** control reopens that
retained conversation, while **New chat** remains the durable discard. Closing
and reopening either Administration surface therefore rehydrates the same
server thread, and assistant turns carry their recorded local time plus the
same session dividers as the employee chat. A view switch is a presentation
choice, never an authorization boundary.

Prompt reminders — the plan question, a due check-in, the EOD nudge — are
scaffolding for the prompt they announce. The companion may show one in the
thread, but it is removed as soon as that prompt is answered or replaced, is
never written to the vault or sent as conversation history, and never replays
in the agent's stored context. A scheduled check-in appears only once its
prompt time arrives: confirming the plan never triggers an immediate check-in
demand. A due check-in leads with the day's overdue count (`N tasks are
overdue`) when open work is past its due date — the one task fact that belongs
in the ask itself, because it is the day's outstanding state — and then the
check-in ask.

Both chat surfaces carry the same voice input contract ([voice input](voice.md)): the record
control takes the send slot only while the draft is empty, and a transcript
lands in the draft for review.

## Mascot and custom assets

Otto is configured once in
desktop/work-os-companion/src/mascot.ts: name, poses, art, and crop. Render
the configured identity through Otto or MascotMark according to surface.

Otto is an ink cartoon: one bold ink outline, flat ivory with a single shadow
tone, and charcoal headphones, mitts, and boots. No gradients, filters, or
realistic shading. He keeps two eyes in every waking pose; the mouth, brows, and
posture carry the state, and colour only supports them. Late is a small clock
badge, never a red face.

Administration adds a charcoal open-front blazer, a signal pocket square, a
brass lapel pin, and thin brass spectacles to the one configured Studio Otto
renderer. The accessories belong to the mascot, so every pose and crop keeps
them without a second art path. Only the still-mounted collapsed pet plays the
one-shot dressing or undressing transition; header marks and chat marks render
the final state without motion. Opening, collapsing, or replaying a pose never
replays the outfit transition, and reduced motion renders the final dressed
state immediately. The collapsed Administration orb carries a small `Admin`
text label so the state never depends on costume alone.

From December 15 through January 7 Otto also wears a cranberry beanie and scarf
in every pose and crop; the [winter season](winter-season.md) guide owns the
dates. In Administration they go over his blazer and glasses, and his pocket
square is left off because the scarf covers it. Bundled still art never changes
with the date.

The mascot is a quiet guide, not a dashboard card and not a status replacement.
It may appear as:

- a small head mark beside agent speech;
- a restrained full figure in a ready hero;
- a full figure on the first-run stage — the connect screen, the welcome, and
  the setup steps — and on the pre-app loading screen and its failure state,
  where he is honestly working at his bench of light or recovering; the
  launch loader is his bench, never a generic widget;
- a compact orb in the floating companion;
- a thinking/recovering/celebrating state when the corresponding event is real.

The compact floating companion has no circular halo or backdrop behind the
mascot. Keep elapsed session time visible while a shift is open, including while
paused; subtract completed breaks and freeze the timer at the current pause.
While on break, Otto keeps his closed-eye resting face and shows a small,
static yellow clock at the upper-right of his head. Blue floating sleep marks
belong only to the off-shift sleep pose. The break clock is a decorative status
cue, not a countdown or a control; the companion's accessible status says
`On break`. Compact head marks omit both indicators. Agent activity and
actionable prompts retain their existing expression priority.
For scheduled arrangements, the elapsed pill is also the shift-progress
instrument: a tube in Otto's ink that fills with flat lime juice from left to
right and is full at the scheduled end. The label stays bold ink over juice and
paper. On a break the elapsed time stops and the label reads `Break · 3h 20m`;
the level keeps following the scheduled day, as on the dashboard. The juice
sloshes only while someone carries him, settles within about two seconds, and
never moves for an app-driven move, at rest, or under reduced motion. A small
orange corner marker remains for attention only; shift progress lives in the
pill. For scheduled arrangements, the companion's accessible name gives the
numeric percentage. Flexible arrangements keep elapsed time visible without
juice, a percentage, or a countdown; follow the
[work-arrangement contract](profile-and-schedule.md#work-arrangements-and-fixed-day-flexible-hours).
The pill describes time only, never productivity or quality.
In the Administration view the `Admin` label takes the same place. Whichever is
shown sits just under his feet and follows them when he is set to small.

For every actionable prompt kind, use the shared `alert`
pose and the [attention sequence](#attention-sequence). That section owns
the bounded timing, snooze replay, and reduced-motion behavior.

Art uses the existing ink/paper/signal palette and never becomes a generic stock
illustration. Do not create a new raster asset where the configured original
asset can be referenced. Mascot motion is removed under reduced motion.

The one place raster art is required is the page-guide film ([page guides](page-guides.md)), and it is
allowed there for the opposite of decorative reasons: it is footage of this
product's own interface rather than an illustration of it, so a guide can show
where a control is instead of describing it. It is generated, never drawn,
and must match the current interaction. Apply the automated checks in
[performance budgets](../implementation.md#performance-budgets), review the
footage when instructions or filmed controls change, and re-shoot chapters
that no longer demonstrate the step.

Otto is his own drag handle. Pressing him and moving 4px carries the window;
a plain click still opens him, and a drag never does. This holds in every closed
state, including while a bubble is open, so no separate grip is drawn. His
tooltip says "Drag to move" and the pointer over him is an open hand. Enter and
Space open him as before. A finger tap opens him; touch does not drag.

The hide control appears on hover or focus, right beside his head at both mascot
sizes. It clears the attention badge and stays put when a bubble opens.

## Speech bubbles

Everything Otto says from the desktop uses one bubble, `SpeechBubble`: lime, with
a tail that points at him, a small line naming the kind of message, a headline,
one supporting line, one ink action, and quiet alternatives. Check-ins, planning,
end of day, recaps, next steps, and Administration arrivals differ in content,
never in form.

Otto does not move when a bubble opens or closes. The window grows around him:
above when there is room, below when he is near the top of the screen, and
sideways at an edge, with the tail following him. A long bubble scrolls inside
its own height and stays on his monitor. Dragging an open bubble carries both,
and the saved position is always his. `useFigureWindow` is the only code that
sizes or places the native window; nothing else may.

## Quiet life and moments

The floating orb is the one surface where Otto moves without an event. At rest he
breathes, blinks, glances aside about twice a minute, and looks toward the
pointer while it is over his own window. He never reads the pointer elsewhere.
My Day, dashboards, and settled chat marks stay event-driven or still.

A moment is a one-shot gesture above the resolved pose. It never changes state,
sends data, or adds copy:

- **Picked up:** dragging him. He lands when the movement stops. Edge snapping
  and other app-driven moves never count.
- **Shift opened or closed:** one wave, only when the change happens while he is
  watching. Restored state, a reconnect, a new day, and a view switch do not.
- **Recap ready:** while awake, he holds the sheet for as long as its bubble is
  open.

A pick-up outranks everything. Working, celebrating, and blocked outrank the
other moments. A shift wave may lead a waiting ask for its one beat, since
opening or closing a shift usually raises one; the bubble and badge stay up. A
moment that loses is dropped, never queued. Hidden
windows pause him. Reduced motion removes the quiet life and shows each moment as
a still pose.

In chat, only the turn in flight moves: his eyes and dots while thinking, his
mouth while the reply is being revealed. The mark is still again once it settles.

## Prompt destinations and dismissal

The collapsed companion's prompt bubble carries the day's current demand
(check-in, agenda, or EOD). Tapping the copy opens the chat; when the demand
has an obvious destination, a compact action at the bottom of the bubble
goes straight there instead of making the employee type first: the EOD prompt
offers `Open EOD review` (the main window's EOD review page) and the agenda
prompt offers `Set today's focus` (the SOD `Plan your day` modal). A check-in
offers `Share update`, which opens the chat, and `Snooze`. The action never
replaces the tap target — both are one click away.

The prompt bubble and the expanded attention card each carry a visible
`Dismiss` action beside the destination action. Compact action labels follow
the companion's text-size setting.
Dismissing silences that prompt for the local workday without hiding the record
behind it: the EOD draft, the focus editor, and the recaps tab stay reachable.
It re-arms on a genuinely new event: the next workday, a new plan revision for
the goal, or a newer recap watermark for the queue. Check-ins keep their snooze;
EOD, goal, and recap reminders are dismissible.

## Workspace-scoped attention

The floating companion's expression is scoped to the active workspace. The
employee ask is computed continuously but never drives the Administration orb;
Administration has its own idle state and its own attention state for a new EOD
submission or reviewed recap. Switching workspaces changes the pose, badge,
bubble, and expanded card immediately, and switching back restores the employee
prompt in the same state it was left, including an undismissed recap or goal.
The admin arrival uses the shared bubble and a lime card above the thread or
inbox, which steps aside while a recap is open; an OS toast used while the window is
hidden states only the count, never an employee name or record body. A new
admin or employee arrival leaves the visible workspace in place. Otto shows a
short reminder with `Open Admin` or `Open My workspace` and `Dismiss`; only an
explicit open switches the view and opens the destination. EOD submissions
notify admins in either workspace. A dismissed reminder leaves the record
available in its own workspace and, where applicable, in the bell.

## Attention sequence

The floating companion starts a bounded three-play attention sequence when an
actionable prompt needs input: repeat the familiar quick movement during each
five-second active window, hold still for one second, then repeat twice. A
snoozed prompt replays the same sequence when it returns. The mascot then stays
still in its alert pose until the employee responds. Never loop continuously,
and remove attention motion under reduced-motion preferences.

**Snooze.** Pressing `Snooze 10 min` counts once. The bubble stays away for the
whole period, then the check-in returns and replays the sequence. If it is still
unanswered twenty minutes after that, it is marked missed. Check the real press-and-expiry path when changing this,
because fixtures start from a different count.
