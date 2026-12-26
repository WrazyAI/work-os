# Administration evidence and integrations

**Use when:** Changing evidence records, restricted screenshots, provider connections, or account mapping.

**Owns:** Provider provenance, integration state, and the audited evidence record.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing employee-attached completion evidence: [Task drawers and completion evidence](../patterns/task-details.md).
- Changing activity recap evidence: [Activity interval reviews](../areas/recaps.md).

**Implementation starting points:** [EvidencePage.tsx](../../../desktop/work-os-companion/src/admin/EvidencePage.tsx) (filters, sections, coming back), [EvidenceCasefile.tsx](../../../desktop/work-os-companion/src/admin/EvidenceCasefile.tsx), [EvidenceCabinet.tsx](../../../desktop/work-os-companion/src/admin/EvidenceCabinet.tsx), [EvidenceConnections.tsx](../../../desktop/work-os-companion/src/admin/EvidenceConnections.tsx), [evidence.css](../../../desktop/work-os-companion/src/admin/evidence.css) (scoped to `.cf` and `.cf-panel`).

**Preview:** `?preview-admin&section=evidence` runs the shipped page over a scripted
backend with invented records (`evidencePreview.ts`). `&state=` takes `sparse`,
`empty`, `loading`, `error`, `stale`, `readonly`, `large`, `long`, `slow` or `manual`;
`&theme=dark` works, and `&person=`, `&source=`, `&date=`, `&disputed` and
`&view=recaps` open it the way a link does. Its requests are listed on
`window.__evidenceRequests`.

## Four sections, one set of filters

**Records**, **Coverage**, **Recaps** and **Connections**. Inside Records a quieter
switch chooses **List** (the Casefile, the default) or **By person** (the Cabinet).
There is no third browsing mode. Search, employee, source, dates and disputed-only
are shared by every section that can answer them; a section leaves out a filter its
record cannot use instead of showing one that does nothing.

Below 900px the page keeps search, an icon button for Activity, and one
[Filters button](../patterns/controls.md#narrow-filters); person, source, dates, kind and
disputed-only are in its sheet. Below 820px the list has no scroll area of its own: the
page scrolls, so the header and filters move out of the way of the records.

Records opened from a folder, a coverage count or a recap are scoped *over* the
page's filters. Back lifts the scope, returns focus to the folder, cell or recap it
came from, and restores the scroll position. A linked person who is missing from the
directory reads as "Linked person"; a link never opens the unfiltered team record.

## Casefile

The queue is grouped by evidence day, newest day and newest record first, with
consecutive calls folded into one row. Cobalt marks the open record; the reading pane
beside it carries the lime cover and the magnifying-glass print, which is this page's
signature and appears nowhere else in administration. **Inspect record** opens the
full provenance. Choosing a record never sends a request.

- Up and Down move the selection and the focus together; Left and Right fold calls.
- At 820px and narrower the queue is the page and a record opens over it.
- A single read returns at most 500 records and counts stop at 20,000. Both limits are
  said on the page, never hidden.
- Observed activity is context. No copy here may call it completed work.
- An inbound call names the person GoHighLevel routed it to. An answered call counts
  as their work, and the note says GoHighLevel does not name who picked up. A missed
  call or voicemail names them as owner only.

## Cabinet

One folder per employee with evidence in the current filters, with their shared
portrait, role, count and sources. Paper colours follow directory order, so a folder
keeps its colour; a portrait is only ever the one the person saved. Records nobody is
credited with (automation, shared accounts, unknown and assigned-only actors) have
their own folder, last and grey, and never sit in a person's. All folder counts come
from one summary read (`folders=1`), not a request per person.

## Coverage

An employee-by-day sheet. Every cell writes its number, so ink strength only repeats
it. It counts every kind together and shows at most 92 days, saying so when the
chosen range is longer.

## Screenshots

- Queue rows, folders and the reading pane never show or request a frame.
- A person's own frame loads only after **View screenshot**.
- Someone else's frame is offered only when the record is disputed or flagged for
  review, and only after a written reason. The server checks again and logs each view.
- A frame, a reason or an error never carries over to the next record.
- A deleted frame keeps its summary and offers no action.

## Connections

GitHub and GoHighLevel each have a sheet with their state, workspace, mapped accounts
and last event or sync. Other providers are one quiet "Coming soon" line, never a
blurred mock. Unmapped accounts wait in a queue: account, event count, last activity,
a person picker, and one **Map account** action that verifies the account and
attributes its earlier events. Accounts whose login ends in `[bot]`, or that name a
known automation actor, are summarised on one line with their event count and never
offered a person, because mapping one would credit machine work to a teammate.

**Manage repositories** lists the organization's repositories with their webhook
state; without a repository-management token it shows the manual setup instead.
**Disconnect** asks a second time. Provider tokens and webhook secrets never reach
the client. Ingested GitHub events are default-branch pushes, pull-request open and
close, submitted reviews, completed workflow runs, deployment status changes, and
issue open and close; every event carries its repository and actor.

## Employee visibility is a separate contract

The [employee Evidence visibility exception](../../design-exceptions.md)
applies to the companion's dedicated employee Evidence destination. Keep this administration record's existing
role, organization, restricted-image, and audit boundaries.
