import assert from "node:assert/strict";
import test from "node:test";
import { toCompletedOutcome } from "../src/lib/work-os-eod-phrasing";

test("a completed task reads as work that already happened", () => {
  assert.equal(toCompletedOutcome("Redeploy the web app on the VPS"), "Redeployed the web app on the VPS");
  assert.equal(toCompletedOutcome("Compare evidence placement in guided employee EOD prototype"), "Compared evidence placement in guided employee EOD prototype");
  assert.equal(toCompletedOutcome("Prototype employee companion EOD redesign"), "Prototyped employee companion EOD redesign");
  assert.equal(toCompletedOutcome("Reconcile the Q4 supplier ledger"), "Reconciled the Q4 supplier ledger");
});

test("regular past forms add the right ending", () => {
  assert.equal(toCompletedOutcome("Ship the pricing model review"), "Shipped the pricing model review");
  assert.equal(toCompletedOutcome("Plan the launch"), "Planned the launch");
  assert.equal(toCompletedOutcome("Log the call"), "Logged the call");
  assert.equal(toCompletedOutcome("Migrate the database"), "Migrated the database");
  assert.equal(toCompletedOutcome("Try the new flow"), "Tried the new flow");
  assert.equal(toCompletedOutcome("Update the plan"), "Updated the plan");
  assert.equal(toCompletedOutcome("Open the pull request"), "Opened the pull request");
  assert.equal(toCompletedOutcome("Scan the inbox"), "Scanned the inbox");
  assert.equal(toCompletedOutcome("Transfer the files"), "Transferred the files");
  assert.equal(toCompletedOutcome("Debug the login flow"), "Debugged the login flow");
});

test("irregular verbs keep their real past form", () => {
  assert.equal(toCompletedOutcome("Write the release notes"), "Wrote the release notes");
  assert.equal(toCompletedOutcome("Build the settings page"), "Built the settings page");
  assert.equal(toCompletedOutcome("Run the migration"), "Ran the migration");
  assert.equal(toCompletedOutcome("Make the summary outcome-focused"), "Made the summary outcome-focused");
  assert.equal(toCompletedOutcome("Send the invoice"), "Sent the invoice");
  assert.equal(toCompletedOutcome("Set up the staging environment"), "Set up the staging environment");
  assert.equal(toCompletedOutcome("Follow up with the vendor"), "Followed up with the vendor");
});

test("a project prefix keeps its name and still reads as done", () => {
  assert.equal(
    toCompletedOutcome("LaunchLoom: complete six-per-niche reference library"),
    "LaunchLoom: completed six-per-niche reference library",
  );
  assert.equal(
    toCompletedOutcome("Work Memory P3: memory API and wider agent reach"),
    "Work Memory P3: memory API and wider agent reach",
  );
  assert.equal(toCompletedOutcome("Update docs: API section"), "Updated docs: API section");
  assert.equal(toCompletedOutcome("Review PR: add tests"), "Reviewed PR: add tests");
});

test("common noun compounds are not mistaken for instructions", () => {
  assert.equal(toCompletedOutcome("Design review"), "Design review");
  assert.equal(toCompletedOutcome("Test plan v2"), "Test plan v2");
  assert.equal(toCompletedOutcome("Demo prep"), "Demo prep");
  assert.equal(toCompletedOutcome("Release notes"), "Release notes");
  assert.equal(toCompletedOutcome("Support ticket triage"), "Support ticket triage");
  assert.equal(toCompletedOutcome("Build pipeline"), "Build pipeline");
  assert.equal(toCompletedOutcome("Launch plan"), "Launch plan");
  assert.equal(toCompletedOutcome("Research notes"), "Research notes");
  assert.equal(toCompletedOutcome("Test suite"), "Test suite");
});

test("titles that are not instructions stay untouched", () => {
  assert.equal(toCompletedOutcome("Board note · November margin"), "Board note · November margin");
  assert.equal(toCompletedOutcome("QA the release"), "QA the release");
  assert.equal(toCompletedOutcome("HVAC site prospecting"), "HVAC site prospecting");
  assert.equal(toCompletedOutcome("Shipped the fix"), "Shipped the fix");
  assert.equal(toCompletedOutcome("Already shipped the fix"), "Already shipped the fix");
  assert.equal(toCompletedOutcome("  "), "");
});

test("case is preserved", () => {
  assert.equal(toCompletedOutcome("deploy the fix"), "deployed the fix");
  assert.equal(toCompletedOutcome("Deploy the fix"), "Deployed the fix");
});
