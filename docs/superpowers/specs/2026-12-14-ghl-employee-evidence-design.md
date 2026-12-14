# GHL Employee Evidence — Design

**Date:** 2026-12-14
**Status:** Approved in conversation; implementation split into phase plans.
**Scope:** Read-only expansion of the existing GoHighLevel (GHL) sync so Work OS can
track employee activity with trustworthy attribution. No writes back to GHL.

## 1. Intent

Work OS currently ingests a thin event envelope for calls, SMS and email, plus
metadata-only snapshots of appointments, contact notes/tasks and opportunities.
GHL holds much more: the contact record, all message channels and content, call
recordings and transcripts, appointment booking provenance, opportunity value
and stage history, notes and tasks in full, and form/survey lead attribution.

The goal is **employee evidence**, not a CRM mirror. Every GHL object is either:

- **Evidence** — someone did something, with an explicit actor; or
- **Reference / context** — who/what/where, ownership, customer actions, system
  state.

Only evidence with an explicit, verified employee actor counts as employee
activity (`performed`). Ownership, automation and customer actions never do.

## 2. Evidence model

Keep the existing `GhlRelation` values:

| Relation | Meaning | Counts as employee activity? |
|---|---|---|
| `performed` | Explicit employee actor + manual source | Yes |
| `assigned_only` | Employee owns/is assigned, no actor recorded | No — context |
| `automation` | Workflow, bulk action, campaign, API, Voice AI | No — triggered |
| `context` | Customer action or system state | No — demand/state |
| `unknown` | No reliable actor | No |

Existing invariants remain: no invented actor; no raw provider payloads in
metadata; sensitive content stays encrypted or out of scope; `verified=true` on
`work_source_accounts` is an explicit admin decision.

## 3. Reference vs evidence

| GHL object | Storage | Evidence? |
|---|---|---|
| Contact | Reference + timeline hub | No — ownership only |
| Location, pipeline/stage, calendar, business, tag, custom-field definition | Reference | No |
| Message / call | Evidence + encrypted content | Yes |
| Note | Evidence | Yes |
| Appointment | Evidence for booking + reference for state | Yes, booking only with actor |
| Opportunity | Reference for state + evidence for changed observations | Yes, change/state rows |
| Task | Reference for state + evidence for completion | Yes, actor usually unknown |
| Form / survey submission | Evidence as lead context | Yes, not employee work |

Reference records are refreshed on their own cadence and never create evidence
rows.

## 4. Identity and mapping

A recurring GHL users sync is **not** added. The authority for attribution is the
existing `work_source_accounts` (`provider='ghl'`, `person_id`, `verified`,
`metadata.shared`).

What is added instead:

1. **Unmapped GHL actors** in Admin Evidence: distinct `actorId` values from GHL
   evidence with event count, last seen, sample titles; map to a Work OS person
   and backfill earlier events through the existing connections API.
2. **On-demand GHL user lookup** (`/users/search`) in the mapping UI so an admin
   can see names/emails and pick an ID. Session cache only; never a reference
   table and never evidence.
3. A one-shot location lookup for timezone/name, cached in reference data.

`verified=true` remains a human decision; only verified mappings can produce
`performed`.

## 5. Scope by area

### 5.1 Contacts — reference hub
Core fields: id, display name, first/last name, email, phone, company name,
`businessId`, timezone, source, `assignedTo`, tags, DND, `lastActivity`,
created/updated, and first/last attribution (UTM/click IDs, referrer, IP, user
agent). Custom fields are definitions + a curated allowlist, added in a later
phase. Never ingest `ssn` or the `Credit Card Authorization-secure` folder.

### 5.2 Users, location, businesses, tags, custom fields, scoring
- **Users:** no recurring sync. Mapping UX only.
- **Location:** fetch for timezone/name; replace the hardcoded
  `America/New_York` in partition planning.
- **Businesses:** context only, later.
- **Tags:** stored on the contact reference; no separate evidence.
- **Custom fields:** definitions + allowlisted values later; not a blanket dump.
- **Scoring:** derived context; skip unless a later use case requires it.

### 5.3 Opportunities — state + deal timeline
Current state in reference: name, monetary value, pipeline/stage, owner, status,
source, lost reason, followers, custom fields, forecast (expected/original close
date, slippage count/days, probability), created/updated/last status change/last
stage change/last action.

State observations become evidence rows when tracked fields change. Actor is
`assignedTo` ownership only → `assigned_only`; never `performed` without an audit
actor. The deal timeline joins the opportunity to its contact's calls, messages,
notes, appointments, tasks and form submissions.

Polling collapses multiple changes between syncs; complete movement history
requires audit logs (public API docs list no audit-log endpoint).

### 5.4 Calendars and appointments
Booking evidence from `createdBy.userId` + `createdBy.source`: `performed` only
for a verified employee and manual/calendar-page source; `booking_widget` is the
contact's action (context); `third_party`/API is automation/unknown. Appointment
state (status, start/end, assigned users, resources, notes, recurrence,
`rescheduledAt`) in reference. Status changes are context unless an actor is
resolved.

### 5.5 Conversations and calls
All channels: Call, SMS, Email, WhatsApp, Instagram, Facebook, Google Business
Messages, live chat. Fetch non-email via the export endpoint with no `channel`
filter; email separately.

Per message/call: direction, sender `userId`, source, status, from/to, body,
attachments, delivery error, provider, conversation ID, call duration/status
(including voicemail), recording and sentence-level transcript.

Attribution: outbound + verified employee + manual source = `performed`; inbound
= context; workflow/bulk/campaign/API = `automation`; `assignedTo` =
`assigned_only`.

Content (body/transcript/recording) is encrypted at rest, access-controlled and
retained (default 90 days, configurable). Recordings live in object storage;
bodies/transcripts in the encrypted content table.

### 5.6 Notes and tasks
Global note search returns body/bodyText/title/color/pinned/attachments/
relations and `createdBy`/`lastUpdatedBy` (`userId`, source, channel, timestamp).
A note with a verified `userId` and manual source is `performed`.

Global task search returns title/body/assignedTo/dueDate/completed/contactId/
businessId. No `createdBy` or `completedBy` in the schema, so tasks are
`assigned_only`/`unknown` until an actor source exists. The per-contact crawl is
replaced by global search.

### 5.7 Forms, surveys, funnels, attribution
Submissions: form/survey ID, contact, createdAt, name/email, all answers,
page URL/title, domain, source/medium, UTM/click IDs, referrer, session IDs,
timestamp. These are customer actions → context, never `performed`. They enable
lead-source attribution and response-time evidence (submission → first employee
outbound message/call). Funnels/pages are reference.

## 6. Architecture

1. **Reference tables**
   - `work_ghl_reference`: `(connection_id, kind, external_id)` unique, `data
     jsonb`, `fingerprint`, `revision`, `observed_at`.
   - `work_ghl_reference_state`: per-connection/kind cursor, state, last sync.
   - Reference sync is separate from evidence sync and must never block evidence
     sync when it fails.
2. **Evidence rows** stay in `work_evidence_events`; extend `ghl` metadata with
   object details (`contactId`, `pipelineId`, `stageId`, `value`, etc.). New
   kinds/actions as phases require (`form_submission`, `stage_changed`, ...).
3. **Actor resolution order:** explicit object actor → change-event actor (audit
   log, later) → assignee only → automation → unknown. Mapping backfill only
   upgrades records explicitly marked `performedEligible` (outbound/manual with
   a recorded actor); inbound, API, automation and assigned-only records are
   never upgraded by a mapping change.
4. **State change detection:** compare reference fingerprints; emit one evidence
   row per changed observation with the most specific provider timestamp and an
   idempotent key.
5. **Content storage:** extend `work_ghl_email_content` additively with
   `content_kind`, `body_cipher`, `transcript_cipher`, `recording_storage_path`,
   `recording_mime_type`; retention purge clears them and deletes recordings.
6. **Client allowlist:** only documented read paths; recording/transcription
   binary reads get an explicit binary method.
7. **Sync cadence:** messages 5 min; appointments/opportunities 5–15 min;
   notes/tasks global search incremental; forms 15–60 min; reference location/
   pipelines weekly, contacts resumable pages on a 24h refresh; 30-day activity
   backfill.

## 7. Phases

- **Phase 0 — Reference foundation + mapping UX + opportunity evidence**
  Reference tables/sync (location, contacts core, pipelines), timezone wiring,
  unmapped GHL actors UI, on-demand users lookup, enriched opportunity snapshot
  fields. *This is the current plan.*
- **Phase 1 — Conversations and calls**
  All channels, bodies, attachments, call metadata, recordings, transcripts.
- **Phase 2 — Appointments, notes, tasks**
  Global notes/tasks search, appointment booking actor, state/change rows.
- **Phase 3 — Forms, surveys, attribution**
  Submissions, answers, UTM/click IDs, funnel/page reference, response time.
- **Phase 4 — Audit/webhook actor hardening (optional)**
  Only if actor-level opportunity/task change history is required. Verify
  audit-log access first; public docs list no endpoint. Webhooks require a
  Marketplace/OAuth app and still lack actors on several events.

## 8. Non-goals and anti-goals

- No writes to GHL; PIT read-only.
- No payments/invoices, reputation/social/courses/custom objects in this design.
- No full custom-field dump; no SSN or credit-card authorization fields.
- No composite productivity score or ranking.
- No guessing actors; unresolved stays unknown.
- No second CRM UI; this is evidence context in existing admin surfaces.

## 9. Assumptions and risks

- Opportunity attribution is owner-level in Phase 0; actor-level needs audit
  logs later.
- Contacts are reference, not evidence; forms are context, not employee work.
- Tasks stay ownership-only until an actor source exists.
- Content retention defaults to 90 days.
- Activity backfill is 30 days; reference is current state.
- GHL rate limits and 21k-contact volume; contact reference sync is resumable.
- v3 field drift must be verified against live payloads during implementation.
- Audit logs have no public API in current docs and may be UI/CSV-only.
