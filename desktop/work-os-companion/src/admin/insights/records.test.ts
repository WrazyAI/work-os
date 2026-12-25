import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../api", async (original) => ({ ...await original<typeof import("../../api")>(), apiRequest: vi.fn() }));

import { apiRequest } from "../../api";
import type { EvidenceRow } from "../types";
import { appUse, isPastDue, ownerTarget, readEvidence, recordWindows, sessionRows } from "./records";

const entry = (id: string, date: string, metrics: unknown = {}, source = "worktivity") => ({ id, evidence_date: date, source, metrics, title: id, person_id: "p" }) as unknown as EvidenceRow;

describe("record windows", () => {
  it("cover every day once, newest first, 31 days at most", () => {
    const windows = recordWindows("2026-09-25", "2026-12-23");
    expect(windows).toEqual([
      { from: "2026-11-23", through: "2026-12-23" },
      { from: "2026-10-23", through: "2026-11-22" },
      { from: "2026-09-25", through: "2026-10-22" },
    ]);
    expect(recordWindows("2026-12-23", "2026-12-23")).toEqual([{ from: "2026-12-23", through: "2026-12-23" }]);
  });
});

describe("evidence", () => {
  beforeEach(() => { vi.mocked(apiRequest).mockReset(); });

  it("splits a full answer by date until nothing is left out", async () => {
    // 130 entries a day for eight days: more than one read can hold.
    const all = Array.from({ length: 8 }, (_, index) => `2026-12-${String(16 + index)}`).flatMap((date) => Array.from({ length: 130 }, (_, index) => entry(`${date}-${index}`, date)));
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      const params = new URL(path, "https://fixture.invalid").searchParams;
      return { evidence: all.filter((row) => row.evidence_date >= params.get("from")! && row.evidence_date <= params.get("to")!).slice(0, Number(params.get("limit"))) };
    });
    const { rows, capped } = await readEvidence("p", "2026-12-16", "2026-12-23");
    expect(capped).toBe(false);
    expect(new Set(rows.map((row) => row.id)).size).toBe(all.length);
    expect(rows).toHaveLength(all.length);
  });

  it("says so when one day alone is too long to list", async () => {
    vi.mocked(apiRequest).mockResolvedValue({ evidence: Array.from({ length: 500 }, (_, index) => entry(String(index), "2026-12-23")) });
    expect((await readEvidence("p", "2026-12-23", "2026-12-23")).capped).toBe(true);
  });

  it("adds app time up to the recorded total, with unnamed time kept apart", () => {
    const rows = [
      entry("1", "2026-12-22", { totalMinutes: 60, topApps: [{ name: "Figma", minutes: 30 }, { name: " Slack ", minutes: 10 }] }),
      entry("2", "2026-12-23", { totalMinutes: 40, topApps: [{ name: "Slack", minutes: 25 }, { name: "", minutes: 5 }] }),
      entry("3", "2026-12-23", { totalMinutes: 999 }, "github"),
    ];
    expect(appUse(rows)).toEqual({ apps: [{ name: "Slack", minutes: 35 }, { name: "Figma", minutes: 30 }], total: 100, other: 35 });
  });
});

it("opens each owner on the same person and days", () => {
  const scope = { personId: "p", from: "2026-12-17", to: "2026-12-23" };
  expect(ownerTarget({ ...scope, kind: "reports" })).toEqual({ section: "review", focus: { personId: "p", reportsFrom: "2026-12-17", reportsTo: "2026-12-23" } });
  expect(ownerTarget({ ...scope, kind: "evidence" })).toEqual({ section: "evidence", focus: { personId: "p", evidenceDate: "2026-12-17", evidenceThrough: "2026-12-23" } });
  expect(ownerTarget({ ...scope, kind: "apps" }).focus).toMatchObject({ evidenceSource: "worktivity", evidenceThrough: "2026-12-23" });
  expect(ownerTarget({ ...scope, kind: "tasks" })).toEqual({ section: "tasks", focus: { personId: "p", taskView: "completed" } });
  expect(ownerTarget({ ...scope, kind: "time" }).section).toBe("people");
});

it("counts a task as overdue only past a recorded due date", () => {
  const due = (due_date: string | null) => isPastDue({ due_date } as Parameters<typeof isPastDue>[0], "2026-12-23");
  expect([due("2026-12-22"), due("2026-12-23"), due(null)]).toEqual([true, false, false]);
});

it("lists the sessions a workday total adds up, rounded as it is", () => {
  const session = (id: string, day: string, seconds: number, paused: number, observed?: number) => ({
    id, shift_date: day, clocked_in_at: `${day}T09:00:00.000Z`, clocked_out_at: new Date(Date.parse(`${day}T09:00:00.000Z`) + seconds * 1000).toISOString(), paused_seconds: paused, ...(observed === undefined ? {} : { observed_seconds: observed }),
  });
  const rows = sessionRows({ id: "p", days: [] }, { from: "2026-12-17", to: "2026-12-23" }, [
    session("net", "2026-12-21", 89, 30), session("server", "2026-12-22", 7200, 0, 3600), session("saturday", "2026-12-19", 3600, 0),
  ]);
  expect(rows.map((row) => [row.id, row.value])).toEqual([["server", "1h 00m"], ["net", "1m"]]);
});
