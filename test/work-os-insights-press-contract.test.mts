import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildInsightGroundingText, insightSynthesisSource } from "../src/lib/aiInsights";
import { getPersonalInsights } from "../src/lib/work-os-insights";
import { comparablePeriod, dailyPlanProgress, insightComparisonRows, insightRangeSummary, insightTrackedMinutes, updateKindBreakdown } from "../desktop/work-os-companion/src/insights";
import * as webInsights from "../src/modules/work-os/employee/insights";
import type { EmployeeInsightsResponse } from "../src/modules/work-os/employee/model";
import type { InsightsData } from "../desktop/work-os-companion/src/types";
import { access, fixture, id, now, org, other, owner, person } from "./helpers/work-os-employee-insights-fixture.mts";

/* These tests push real server output through the companion's own helpers, so
 * hand-written UI fixtures cannot hide a disagreement between the two. */

// The companion sits outside the root tsconfig, so the runner compiles its JSX to
// the classic React.createElement form.
Object.assign(globalThis, { React });

// Its shared buttons bring their stylesheet along, which only the bundler reads.
registerHooks({
  resolve: (name, context, next) => (name.endsWith(".css") ? { url: "data:text/javascript,", shortCircuit: true } : next(name, context)),
});
const { DayRecordPanel } = await import("../desktop/work-os-companion/src/InsightPressDialogs");

type Fixture = Awaited<ReturnType<typeof fixture>>;
const TODAY = "2026-11-04";

async function doneTask(f: Fixture, n: number, title: string, date = TODAY) {
  await f.database.query(`insert into work_tasks(id,user_id,organization_id,provider_task_id,title,completed,completed_at,provider_created_at,assignee_person_ids)
    values ($1,$2,$3,$4,$5,true,$6::date + interval '15 hours','2026-10-01',array[$7::uuid])`, [id(n), owner, org, `task-${n}`, title, date, person]);
  await f.database.query(`insert into work_task_day_events values ($1,$2,$3,$4,$5::date,'completed',$5::date + interval '15 hours',$5::date + interval '15 hours','{"completed":true}')`, [id(n + 5000), org, person, id(n), date]);
}

async function openTask(f: Fixture, n: number, title: string) {
  await f.database.query(`insert into work_tasks(id,user_id,organization_id,provider_task_id,title,provider_created_at,assignee_person_ids)
    values ($1,$2,$3,$4,$5,'2026-10-01',array[$6::uuid])`, [id(n), owner, org, `task-${n}`, title, person]);
}

async function plan(f: Fixture, items: Array<{ task: number; state: "open" | "completed"; disposition?: string }>, date = TODAY) {
  await f.database.query(`insert into work_daily_plans(id,organization_id,person_id,shift_date,status) values ($1,$2,$3,$4,'confirmed')`, [id(8000), org, person, date]);
  for (const [index, item] of items.entries()) {
    await f.database.query(`insert into work_daily_plan_items(id,plan_id,task_id,disposition,completion_state) values ($1,$2,$3,$4,$5)`, [id(8100 + index), id(8000), id(item.task), item.disposition ?? "selected", item.state]);
  }
}

async function load(range: "day" | "7d" | "30d" = "7d"): Promise<InsightsData> {
  return JSON.parse(JSON.stringify(await getPersonalInsights(access, range, TODAY, now)));
}

function dayRecord(data: InsightsData) {
  const noop = () => undefined;
  return renderToStaticMarkup(React.createElement(DayRecordPanel, {
    day: data.days.at(-1)!, days: data.days, onSelectDate: noop, onReference: noop, onCorrect: noop, onOpenDailyBreakdown: noop, onOpenAppTime: noop,
  })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

async function withFixture(run: (f: Fixture) => Promise<void>) {
  const f = await fixture();
  try { await run(f); } finally { await f.close(); }
}

test("plan progress counts plan items, not every task finished that day", () => withFixture(async (f) => {
  await openTask(f, 1, "Planned and still open");
  await doneTask(f, 2, "Unplanned one");
  await doneTask(f, 3, "Unplanned two");
  await plan(f, [{ task: 1, state: "open" }]);
  const data = await load();
  assert.partialDeepStrictEqual(dailyPlanProgress(data.days.at(-1)!), { state: "recorded", planned: 1, completed: 0, percent: 0, outsidePlan: 2 });
  assert.equal(insightRangeSummary(data).commitmentRate, 0);
  assert.equal(insightComparisonRows(data).find((row) => row.key === "planCompletion")?.currentDisplay, "0 of 1 (0%)");
  const record = dayRecord(data);
  assert.match(record, /0 of 1 planned tasks completed/);
  assert.match(record, /2 additional tasks completed outside the plan/);
}));

test("an empty plan has no percentage, and a day without a plan adds nothing to the period", () => withFixture(async (f) => {
  await doneTask(f, 2, "Unplanned one");
  await doneTask(f, 3, "Yesterday, no plan", "2026-11-03");
  await plan(f, []);
  const data = await load();
  assert.partialDeepStrictEqual(dailyPlanProgress(data.days.at(-1)!), { state: "empty", percent: null, outsidePlan: 1 });
  assert.partialDeepStrictEqual(dailyPlanProgress(data.days.at(-2)!), { state: "none", percent: null, outsidePlan: null });
  assert.equal(insightRangeSummary(data).commitmentRate, null);
}));

test("a deferred plan item finished anyway is not work outside the plan", () => withFixture(async (f) => {
  await doneTask(f, 2, "Planned");
  await doneTask(f, 3, "Deferred then finished");
  await plan(f, [{ task: 2, state: "completed" }, { task: 3, state: "completed", disposition: "deferred" }]);
  const data = await load();
  assert.partialDeepStrictEqual(dailyPlanProgress(data.days.at(-1)!), { planned: 1, completed: 1, percent: 100, outsidePlan: 0 });
}));

test("the day record names the tasks that were completed", () => withFixture(async (f) => {
  await openTask(f, 1, "Still open");
  await doneTask(f, 2, "Finished task");
  await plan(f, [{ task: 1, state: "open" }]);
  const data = await load();
  const tasks = data.days.at(-1)!.references.filter((reference) => reference.type === "task");
  assert.deepEqual(tasks.map((reference) => [reference.label, reference.completed]), [["Finished task", true], ["Still open", false]]);
  assert.match(dayRecord(data), /Tasks completed · 1 (Task )?Finished task/);
}));

test("a day without Worktivity rows is not recorded rather than zero minutes", () => withFixture(async (f) => {
  await doneTask(f, 2, "Finished task");
  assert.equal(insightTrackedMinutes((await load()).days.at(-1)!), null);
  await f.database.query(`insert into work_evidence values ($1,$2,$3,$4,'worktivity','Summary','{"totalMinutes":0}')`, [id(9500), owner, person, TODAY]);
  assert.equal(insightTrackedMinutes((await load()).days.at(-1)!), 0);
}));

test("check-in types count only the check-ins that the day totals count", () => withFixture(async (f) => {
  await f.database.query(`insert into work_check_ins values ($1,$3,$4,$5,true,'Moved it on','material_progress'), ($2,$3,$4,$5,false,'Unconfirmed','blocked')`, [id(9600), id(9601), org, person, TODAY]);
  const data = await load();
  assert.equal(data.days.at(-1)!.updates, 1);
  assert.deepEqual(updateKindBreakdown(data.updateKinds).filter((slice) => slice.value > 0).map((slice) => [slice.key, slice.value]), [["progress", 1]]);
}));

test("someone with no earlier history gets no comparison instead of a rise from zero", () => withFixture(async (f) => {
  await doneTask(f, 2, "First week");
  const data = await load();
  assert.equal(data.comparison, undefined);
  assert.equal(comparablePeriod(data), null);
  assert.doesNotMatch(data.brief.wins.join(" "), /earlier period/i);
}));

test("a quiet earlier period still compares when older history exists", () => withFixture(async (f) => {
  await doneTask(f, 2, "This week");
  await f.database.query(`insert into work_sessions(id,organization_id,person_id,shift_date) values ($1,$2,$3,'2026-09-01')`, [id(9700), org, person]);
  const data = await load();
  assert.equal(comparablePeriod(data)?.totals.tasksCompleted, 0);
  assert.equal(insightComparisonRows(data).find((row) => row.key === "tasksCompleted")?.deltaDisplay, "Up from 0");
}));

test("an older finished task counts as history on its own", async () => {
  for (const source of ["recorded event", "completion time only"]) {
    await withFixture(async (f) => {
      await doneTask(f, 2, "This week");
      await doneTask(f, 3, "Weeks ago", "2026-10-05");
      if (source === "completion time only") await f.database.query("delete from work_task_day_events where task_id = $1", [id(3)]);
      assert.equal(comparablePeriod(await load())?.totals.tasksCompleted, 0, source);
    });
  }
});

test("a colleague's older finished task is not this person's history", () => withFixture(async (f) => {
  await doneTask(f, 2, "This week");
  await doneTask(f, 3, "Theirs", "2026-10-05");
  await f.database.query("update work_tasks set assignee_person_ids = array[$2::uuid] where id = $1", [id(3), other]);
  await f.database.query("update work_task_day_events set person_id = $2 where task_id = $1", [id(3), other]);
  assert.equal((await load()).comparison, undefined);
}));

test("work finished in the earlier period is enough to compare against", () => withFixture(async (f) => {
  await doneTask(f, 2, "Last week", "2026-10-27");
  assert.equal(comparablePeriod(await load())?.totals.tasksCompleted, 1);
}));

test("the written summary is grounded in the same plan figures as the page", () => withFixture(async (f) => {
  await openTask(f, 1, "Planned and still open");
  await doneTask(f, 2, "Unplanned one");
  await doneTask(f, 3, "Unplanned two");
  await plan(f, [{ task: 1, state: "open" }]);
  const grounding = buildInsightGroundingText(insightSynthesisSource(await getPersonalInsights(access, "7d", TODAY, now), "7d"));
  assert.match(grounding, /Totals: .*0\/1 planned tasks completed/);
  assert.match(grounding, /2026-11-04: .*no app time recorded, 0\/1 planned tasks done, 2 completed tasks/);
}));

test("the web page reports the same plan figures as the companion and the written summary", () => withFixture(async (f) => {
  await openTask(f, 1, "Planned and still open");
  await doneTask(f, 2, "Planned and done");
  await doneTask(f, 3, "Unplanned");
  await plan(f, [{ task: 1, state: "open" }, { task: 2, state: "completed" }]);
  const data = await load();
  const web = data as unknown as EmployeeInsightsResponse;
  assert.deepEqual(webInsights.insightPlanTotals(web.days), { planned: 2, completed: 1, percent: 50 });
  assert.equal(webInsights.insightRangeSummary(web).commitmentRate, insightRangeSummary(data).commitmentRate);
  assert.equal(webInsights.insightSeries(web.days).at(-1)?.completionPercent, 50);
  assert.equal(webInsights.consistencyChips(web.consistency, web.days).find((chip) => chip.key === "commitments")?.value, "50%");
  const grounding = buildInsightGroundingText(insightSynthesisSource(await getPersonalInsights(access, "7d", TODAY, now), "7d"));
  assert.match(grounding, /Totals: .*1\/2 planned tasks completed/);
}));

test("every day carries plan figures even when nobody planned anything", () => withFixture(async (f) => {
  await doneTask(f, 2, "This week");
  await doneTask(f, 3, "Last week", "2026-10-27");
  const data = await load();
  const days = [...data.days, ...data.comparison!.days];
  assert.equal(days.length, 14);
  for (const day of days) assert.deepEqual(day.planAdherence, { selected: 0, selectedCompleted: 0, deferred: 0, removalProposed: 0 }, day.date);
  assert.equal(webInsights.insightRangeSummary(data as unknown as EmployeeInsightsResponse).commitmentRate, null);
}));
