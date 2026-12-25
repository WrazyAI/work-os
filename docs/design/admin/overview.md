# Administration overview

**Use when:** Changing the companion's Dispatch desk, its inbox, team card,
decision queue, activity feed, workday record, observed time or sources, or the
web signal board.

**Owns:** The overview's reading order, decision wording and order, chart
contracts, and actionable measures.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing observed-time charts: [Insights and analytical charts](../areas/insights.md).
- Changing person destinations: [Administration people and person record](people.md).
- Checking or extending the preview states: [Dispatch verification](../../verification/admin-overview-dispatch.md).

**Implementation starting points:** [OverviewPage.tsx](../../../desktop/work-os-companion/src/admin/OverviewPage.tsx) (reads and failure), [Dispatch.tsx](../../../desktop/work-os-companion/src/admin/Dispatch.tsx) (page), [DispatchPanels.tsx](../../../desktop/work-os-companion/src/admin/DispatchPanels.tsx) (dialogs), [dispatchModel.ts](../../../desktop/work-os-companion/src/admin/dispatchModel.ts) (every sentence and number), [DispatchArt.tsx](../../../desktop/work-os-companion/src/admin/DispatchArt.tsx), [dispatch.css](../../../desktop/work-os-companion/src/admin/dispatch.css). Web: [AdminOverviewSignal.tsx](../../../src/modules/work-os/admin/AdminOverviewSignal.tsx).

## The dispatch desk

The companion **Overview** is one operator's desk, printed in the Paper Trail
family: ivory stock, ink type, one lime sheet and one cobalt sheet. The lime
**Needs attention** panel holds the decision that comes next and the cobalt
**Team now** card says who is on shift. **Decision queue**, **Recent activity**,
**Last seven workdays** and a **Today** line sit below on plain paper. Lime
means "act here" and cobalt means "the team"; no other section takes a fill.

**Needs attention.** One issue at a time: a headline, one sentence, one primary
action and **Details**. The illustrated folder carries a different sheet and
seal for each kind of issue. Previous and Next appear only when there are two or
more issues, wrap at both ends, and show the position. The inbox and the queue
always show the same issue.

**Order.** Severity comes from the server. Within a severity the order is fixed:
setup, connection, disputed evidence, reports to review, missing reports,
employee concerns, overdue tasks, then anything this build doesn't know. A
changing count never reorders the queue.

**Wording.** State what happened, who or what it affects, and the period. Name a
person only when the loaded records account for the whole count; otherwise use
the count. Never add categories together: a missing report can also be an
employee concern, and the details panel says so.

**After a refresh.** Selection follows the issue's code. When the selected issue
has been handled, the desk moves to whatever now holds its place. It does not
animate, announce, or move focus. Choosing a queue row with the pointer, Enter or Space opens its record. Resting the
pointer on a row, or moving focus to it, shows it in the lime panel first, quietly.
Opening a record and coming back restores the
selected issue and the scroll position, through the memory every section shares
([Returning to a section](shell.md#returning-to-a-section)).

**An empty queue.** "No decisions waiting" appears only when the snapshot,
setup check and concern summary have all answered. Otherwise the panel says "No
decisions found so far" and names the check that is missing.

**Team now.** People on shift out of everyone, then paused, off shift and not
observed. The four groups never overlap: a paused person is counted as paused, not as
on shift, here, in the panel, in People and in the notifications summary
(`onShiftNow`). Attendance is provider-confirmed
context, never a productivity signal. Missing attendance stays **Not observed**
and is never turned into off shift. An observation older than ten minutes is
labelled last known. The panel filters by state, adds search above twelve
people, and shows twenty-four at a time. The portrait or photo the person
[shows](settings.md#portraits-across-the-app) comes first; without either a
person gets their initials on an engraved pattern. Nothing about them is guessed
from a name.

**Recent activity.** The day's records, newest first, in the operator's local
time. Rows expand in place, stay open through a refresh, and open the exact
report or recap when the server supplies one.

**Last seven workdays.** Tasks completed, Check-ins, Recaps and Evidence records
open one workday record. Comparisons use daily averages and name the real number
of earlier workdays, because an older server sends ten workdays, not fourteen.
Solid lime bars are the last seven, hatched bars the seven before, and dashed
rules the averages. One bar is in the tab order; arrows, `Home` and `End` move
between days, and **Every workday in numbers** holds the exact table. The period
total never changes while days are inspected.

**Observed time.** Clock-in to clock-out minus recorded pauses, by workday and
by person, with sessions that need a correction first. A workday without a
session record reads "No record", never zero. Observed time is distinct from app
tracking and evidence counts, and it is never a score.

**Sources and setup.** The snapshot's own time, the last record from each
source, and the setup checks. A quiet source is not called broken, and a cached
snapshot is not called live.

**Dialogs.** Every detail opens in the shared `InsightDialog`, so there is one
layer, a fixed header and one inset scroll region. Opening a record from a
dialog closes the dialog first. Focus returns to the trigger, or to the inbox
when paging replaced it.

**States.** Loading reserves the page's geometry. A failed refresh keeps the
last snapshot, says so with its time, and offers **Try again**. A first load
that fails says nothing can be counted as clear. A failed setup check stays
local to the queue.

**Motion.** Only the operator's own Previous, Next or queue choice moves the
inbox: the sheet files up and the seal lands, under 260ms and interruptible.
Polls never animate, counts never tick, and reduced motion removes all of it.

**Scope.** Styles live under `.dispatch`; shell adjustments apply only through
`:has(.dispatch)`. Prototype boards stay behind the development preview.

## Web signal board

The web administration keeps the earlier signal board over the same read model:
Pulse, Daily shape, Right now, Observed time, People, Decisions, and Sources.
Its pulse controls link to the web records, person rows deep-link to the
roster's person drawer, and the **Setup and sources** disclosure carries
readiness and freshness together. It stays one instrument without section cards,
and its fourteen-workday charts follow the same counting and observed-time rules
as above. Port Dispatch there only as its own piece of work.
