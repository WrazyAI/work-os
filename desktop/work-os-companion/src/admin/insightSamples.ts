import type { AdminInsightPersonDay, AdminInsightRange } from "./types";
import { PEOPLE } from "./adminFixtures";

export const updateLabels = ["Progress", "Completion claim", "Blocked", "Priority change", "Unplanned work"];
export const appLabels = ["Visual Studio Code", "Chrome", "Figma", "Slack", "Notion"];
const zero = { observedMinutes: 0, outcomesCompleted: 0, outcomesLate: 0, updates: 0,
  substantiveUpdates: 0, eodSubmitted: 0, eodApproved: 0, eodRejected: 0,
  planned: 0, plannedCompleted: 0, evidenceOutput: 0, evidenceActivity: 0,
  trackedMinutes: 0, corrections: 0, overdue: 0 };
type Counts = typeof zero;
export type SampleDay = AdminInsightPersonDay & Counts & { kinds: number[]; apps: number[] };
export type SamplePerson = { id: string; name: string; role: string; days: SampleDay[]; totals: Counts };

export const ratio = (value: number, base: number) => base ? Math.round(value * 100 / base) + "%" : "—";
export function sum(rows: Counts[]) {
  const result = { ...zero };
  for (const row of rows) {
    for (const key of Object.keys(zero) as (keyof Counts)[]) result[key] += row[key];
  }
  return result;
}

export function offsetDate(date: string, offset: number) {
  return new Date(Date.parse(date + "T12:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
}

export function workdays(start: string, length: number) {
  return Array.from({ length }, (_, i) => offsetDate(start, i))
    .filter(date => ![0, 6].includes(new Date(date).getUTCDay()));
}

// Generate once per calendar day and teammate, so overlapping ranges agree.
function sampleDay(date: string, index: number, sparse: boolean): SampleDay {
  const serial = Date.parse(date) / 86400000;
  const seed = (serial * 37 + index * 61 + index * serial * 13) % 997;
  const kinds = updateLabels.map(() => 0);
  const apps = appLabels.map(() => 0);
  if (index === 7 || seed % 9 === 0) return { date, ...zero, kinds, apps };
  const outcomesCompleted = +(seed % 5 < 3) + +(seed % 11 === 0);
  const plannedCompleted = Math.min(outcomesCompleted, 1);
  const updates = 1 + seed % 3;
  for (let i = 0; i < updates; i++) {
    const kind = (seed + i * 7) % 12;
    kinds[kind < 6 ? 0 : kind < 9 ? 1 : kind - 7]++;
  }
  const correction = +(index === 5 && serial % 11 === 0);
  const observedMinutes = correction ? 0 : 54 + seed % 389;
  const trackedMinutes = sparse ? 0 : 27 + seed % 262;
  const first = (index + Math.floor(seed / 10)) % appLabels.length;
  apps[first] = Math.floor(trackedMinutes * .68);
  apps[(first + 1) % apps.length] = trackedMinutes - apps[first];
  const eodSubmitted = +(seed % 5 !== 0);
  return { date, kinds, apps, observedMinutes, trackedMinutes, outcomesCompleted,
    outcomesLate: +(outcomesCompleted > 0 && seed % 7 === 0), updates,
    substantiveUpdates: updates - +(seed % 3 === 1), eodSubmitted,
    eodApproved: +(!!eodSubmitted && seed % 4 !== 0), eodRejected: +(!!eodSubmitted && seed % 12 === 0),
    plannedCompleted, planned: Math.max(plannedCompleted, +(seed % 4 !== 0)) + +(seed % 8 === 1),
    evidenceOutput: seed % 3, evidenceActivity: sparse ? 0 : 1 + seed % 8, corrections: correction,
    overdue: +(seed % 19 === 0) };
}

export function appBreakdown(days: SampleDay[]) {
  return appLabels.map((label, i) => ({
    label, value: days.reduce((n, day) => n + day.apps[i], 0),
  })).filter(item => item.value > 0).sort((a, b) => b.value - a.value);
}

export function insightSample(today: string, range: AdminInsightRange, personId: string, scenario: string | null) {
  const length = parseInt(range, 10);
  const from = offsetDate(today, 1 - length);
  const sparse = scenario === "sparse";
  const roster = scenario === "empty" ? [] : sparse ? PEOPLE.slice(0, 2) : PEOPLE;
  const dates = workdays(from, length);
  const previousDates = workdays(offsetDate(from, -length), length);
  const people: SamplePerson[] = [];
  const prior: SampleDay[] = [];
  roster.forEach(({ id, name, role }, index) => {
    if (personId && id !== personId) return;
    const days = dates.map(date => sampleDay(date, index, sparse));
    people.push({ id, name, role, days, totals: sum(days) });
    if (!sparse) prior.push(...previousDates.map(date => sampleDay(date, index, false)));
  });
  const days = people.flatMap(person => person.days);
  const series = dates.map((date, index) => ({ date, ...sum(people.map(person => person.days[index])) }));
  const timeSeries = series.map((point, index) => ({
    date: point.date, totalMinutes: point.observedMinutes,
    people: people.map(person => ({ personId: person.id, name: person.name, minutes: person.days[index].observedMinutes })),
  }));
  const kinds = updateLabels.map((label, i) => ({
    label, value: days.reduce((n, day) => n + day.kinds[i], 0),
  })).sort((a, b) => b.value - a.value);
  return { roster, people, series, timeSeries, from, today, sparse, range,
    totals: sum(days), previous: sparse ? null : sum(prior),
    active: people.filter(person => person.totals.updates || person.totals.observedMinutes).length,
    apps: appBreakdown(days), kinds };
}
export type InsightSample = ReturnType<typeof insightSample>;
