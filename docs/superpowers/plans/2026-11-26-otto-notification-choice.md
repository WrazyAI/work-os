# Otto Notification Choice Implementation Plan

> **For agentic workers:** Use inline execution. Track progress in Work OS task `bc95f400-2a69-4904-84fc-aa2e567d32a3`.

**Goal:** Notification arrival keeps the current workspace and offers a compact Open/Dismiss choice.

**Architecture:** Keep the existing authority for team EOD arrivals and personal workday reminders. Present attention in the floating companion and use its existing explicit handoff to the main window for navigation.

**Tech Stack:** React, Vite, Tauri events, Vitest.

**Spec:** Approved local Otto prototype: 228px width cap within the native window, Small/Medium text scaling, explicit actions in both directions, EOD submission reaches admins, and dismissal does not change underlying work.

## Global Constraints

- Preserve role and account scope, normal notification bell reads, and user-initiated navigation.
- Never switch on arrival. Dismissal is local to the reminder; genuinely new work can surface.
- Keep the existing speech, review, goal, and snooze workflows.

## Review Focus

- First EOD in an empty daily queue still announces.
- Duplicate polls never announce the same EOD twice.
- A dismissed recap stays reviewable, with a new recap allowed to surface.
- An open action goes to the relevant workspace and destination.
- Narrow and enlarged-text rendering keeps both actions reachable.

## Tasks

- [x] Extend arrival and render tests to cover the empty EOD baseline and visible Dismiss actions; verify failures.
- [x] Remove arrival-triggered view switching in `App.tsx` and `AvatarApp.tsx`; route explicit opens through existing handoffs. Fix the EOD baseline in `adminOtto/attention.ts`.
- [x] Render compact workspace prompts and visible dismiss actions for EOD, goal and recap surfaces; preserve existing local dismissal tokens.
- [x] Verify affected tests, type checks and rendered companion fixture, record results and queue one release outcome.

## Verification

- Companion suite: 2,154 passed; final focused companion checks: 442 passed. Focused Work OS checks: 9 passed.
- Chromium at 200px and 320px: explicit switching both ways, visible dismiss actions, app text scaling, keyboard focus restoration, and dismissing the recap retry back to the compact mascot.
- CodeRabbit identified one duplicate-submission case, now covered by a regression test. Its question about employee-mode event payloads was resolved by the existing admin-scope normalization.
- TestSprite could not start the EOD/goal fixture test because its workspace is on a billing hold.
- Companion release gate: 2 of 5 pending outcomes.
