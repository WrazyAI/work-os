// The recap filter has one definition shared by the web employee panel, the web
// admin Evidence list, and both companion streams. Unfinished means ready and
// still AI-inferred; any completed review is finished regardless of who made it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isUnreviewedRecap } from "../packages/work-os-shared/src/recap-review";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("only a ready inferred recap is unapproved", () => {
  assert.equal(isUnreviewedRecap({ generationStatus: "ready", reviewStatus: "inferred" }), true);
  assert.equal(isUnreviewedRecap({ generationStatus: "preparing", reviewStatus: "inferred" }), false);
  assert.equal(isUnreviewedRecap({ generationStatus: "failed", reviewStatus: "inferred" }), false);
  assert.equal(isUnreviewedRecap({ generationStatus: "unavailable", reviewStatus: "inferred" }), false);
});

test("every completed review is finished regardless of reviewer", () => {
  for (const source of ["employee", "admin", "payroll_auto"] as const) {
    assert.equal(isUnreviewedRecap({ generationStatus: "ready", reviewStatus: "confirmed", reviewSource: source }), false);
    assert.equal(isUnreviewedRecap({ generationStatus: "ready", reviewStatus: "amended", reviewSource: source }), false);
  }
});

test("an admin payload without generation status still filters on review status", () => {
  assert.equal(isUnreviewedRecap({ reviewStatus: "inferred" }), true);
  assert.equal(isUnreviewedRecap({ reviewStatus: "confirmed" }), false);
});

test("the web employee panel offers an unapproved filter with a status toast", () => {
  const panel = read("src/modules/work-os/employee/EmployeeActivityRecaps.tsx");
  assert.match(panel, /ListFilter/);
  assert.match(panel, /isUnreviewedRecap/);
  assert.match(panel, /aria-pressed=\{unapprovedOnly\}/);
  assert.match(panel, /Showing only unapproved recaps/);
  assert.match(panel, /Showing all recaps/);
  assert.match(panel, /No unapproved recaps/);
  assert.match(panel, /Show all recaps/);
  assert.match(panel, /isUnreviewedRecap\(interval\) \? "unreviewed"/);
});

test("the inferred employee pill is orange-outlined instead of quiet grey", () => {
  const ui = read("src/modules/work-os/employee/ui.tsx");
  assert.match(ui, /unreviewed/);
  assert.match(ui, /--status-warn/);
});

test("the admin evidence recap list filters to recaps awaiting employee review", () => {
  const page = read("src/modules/work-os/admin/AdminEvidence.tsx");
  assert.match(page, /isUnreviewedRecap/);
  assert.match(page, /aria-pressed=\{awaitingOnly\}/);
  assert.match(page, /Showing only recaps awaiting employee review/);
  assert.match(page, /Showing all recaps/);
  assert.match(page, /No recaps awaiting employee review/);
  assert.match(page, /Show all recaps/);
});
