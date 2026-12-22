# Employee Evidence

**Use when:** Changing the companion's employee Evidence page, its printed slip, or its full record.

**Owns:** The Postmark journal and slip, record attribution wording, day/search/filter behavior, and the record dialog.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing whether employees can reach the page: [design exceptions](../../design-exceptions.md).
- Changing file preview or download: [Task details and evidence](../patterns/task-details.md).
- Changing async states or dates: [Data and state](../patterns/data-and-state.md).
- Working on team evidence: [Administration evidence](../admin/evidence.md), which keeps its own design.

**Implementation starting points:** [EvidenceView.tsx](../../../desktop/work-os-companion/src/app/views/EvidenceView.tsx), [EvidenceSlip.tsx](../../../desktop/work-os-companion/src/EvidenceSlip.tsx), [EvidenceRecordDialog.tsx](../../../desktop/work-os-companion/src/EvidenceRecordDialog.tsx), [evidenceJournal.ts](../../../desktop/work-os-companion/src/evidenceJournal.ts).

## Postmark

A quiet journal sits beside one printed, postmarked slip. The slip is the only
decorated object on the page. Its rules live in `evidence-postmark.css`, scoped
to `.paper-evidence` and the portalled `.paper-evidence-layer`; task, EOD, and
administration evidence never inherit them. The sheet loads even while the page
is off, so its class names must not match one an administration surface uses.

- **Stocks.** Each source has a paper, an ink, and an original line print:
  GitHub lime, Loom lilac, Worktivity blue, task records apricot, and butter for
  every other source. Stocks stay the same in both themes. The prints are inline
  SVG and hidden from assistive technology.
- **The postmark prints the page's date.** It never means approved, verified, or
  complete, and no print or icon uses a check mark.
- **Selection.** The current row takes the panel color, a lime edge, and
  `aria-current`. The slip follows at once. Pointer selections settle in 160ms;
  keyboard browsing does not animate.
- **Record numbers** follow the day's oldest-first order, so sorting, searching,
  or filtering never renumbers a record.

## Truth rules

- Show when an event happened, in the shift's timezone. Never substitute the
  time a row was saved: say `No time`. A daily total has no clock time and says
  `All day`. Name the date when it differs from the page's day.
- `By you` needs evidence that the employee took the action. Workflows and
  deployments are `Automated`. A merged or closed pull request is
  `On your pull request`, because the record does not say who merged it. A push
  is `Linked to you`: it is filed under the commit's author, not the pusher.
- `Attached by you` needs a file the employee attached. Say when an agent or an
  administrator attached it.
- Worktivity is context. It never confirms completed work, and the page shows no
  productivity rating.
- Loom shows only the saved title, summary, and link. Do not invent a thumbnail,
  duration, or player.
- Corrections (`Retracted`, for example) appear on the row, slip, and record.
- An unknown source gets a readable name and the butter stock.
- Links must be plain `http(s)` without credentials. Files open only through the
  authenticated loader, on request, and their object URLs are released.

## Finding records

Previous, next, and the date picker move by calendar day, weekends included, and
stop at the current shift day. Every read uses the person-scoped day route.
Changing day clears the selection and cancels the earlier read. Category counts
describe the current search. The selected record is always read from the visible
list, so a filter, refresh, or date change cannot leave a stale slip.

## Layout and keyboard

The page measures its own width because the rail can be open or closed. From
680px it shows the journal and slip together; below that, rows open the full
record. At 560px and below the record fills the window. In windows up to 700px
tall the record controls move above the slip.

Rows are one tab stop. Up, Down, Home, and End move through them and Enter opens
the record, where Left and Right move and Escape closes. Closing returns focus to
the row the reader ended on, or to View record when that opened it.

## Development previews

`?preview-evidence` renders the production page with invented records.
`?preview-evidence&paper=postmark` keeps the approved prototype for comparison.
