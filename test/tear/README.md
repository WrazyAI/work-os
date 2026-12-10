# Tear bug-hunt reproductions

These tests exercise real Work OS modules with Tear. They are exploratory
reproductions and are intentionally **not** part of `work-os:test` yet: each
failing property/model below reproduces a current bug, so wiring them into the
default suite would fail CI until the bugs are fixed.

## Setup

```bash
npm install --save-dev @anomaly/tear
# Model tests also need Bun on PATH; property tests run under node:test.
```

Run the model test with the bundled `tear` CLI:

```bash
npx tear test test/tear/payroll-decisions.tear.ts --runs 200
```

Run a property test with Node and the `tsx` loader:

```bash
node --test --import tsx test/tear/<file>.probe.mts
```

## Reproduced bugs

### 1. A payroll re-decision is not last-decision-wins

`excluded` followed by `acknowledged` on the same `unverified_gap` leaves the
time in `manualExcluded` while `decisionState` and the finding status say
`acknowledged`. Applying `acknowledged` alone keeps the time payable. The API
accepts the second action for an already-resolved finding; a fresh client can
therefore persist a day whose status and totals disagree.

- Model: `test/tear/payroll-decisions.tear.ts`
- Property: `test/tear/payroll-decision-path.probe.mts`
- Model replay: `tpbt1_VFBCVAEBTzPxTlEPwbICAAIDAAAAAAAAAwAAAADflhtM`
- Property replay: `tpbt1_VFBCVAEAIN1P7VYWyKsCAgMAAAMABAAAAQMAAQABAQMBAQwrKgY`

### 2. Evidence sampling drops the newest frame

When app transitions alone fill the frame budget, `selectIntervalEvidence`
keeps the first `maxFrames` priorities and slices off the last frame. That
contradicts its contract to keep the first and last usable frames, and the
latest screenshot can be missing from the recap evidence (and from the cache
hash that decides whether to re-synthesize).

- Property: `test/tear/interval-evidence-edges.probe.mts`
- Replay: `tpbt1_VFBCVAEA3db49KO1qSYCAAcAABAAAgAAAQABAWtdSpU`

### 3. A PostgreSQL DATE shifts a day in UTC+ process timezones

`pg` parses a `date` column as local midnight. `adminTaskCalendarDate` converts
that `Date` with `toISOString()`, so a process ahead of UTC renders the previous
calendar day for due/created dates and can change overdue status.

- Property: `test/tear/admin-task-date.probe.mts`
- Replay (under `TZ=Europe/Berlin`):
  `tpbt1_VFBCVAEAmmoK7tExHdgDAD0AAAwAABwAAwAAAQABAQACAdZFARc`
- The same property passes under `TZ=UTC`, which is why the default suite does
  not see it.
