import { describe, expect, it } from "vitest";
import { arrangeEvidence, buildEvidenceRecords, countEvidence, evidenceTimeLabel, safeEvidenceUrl, searchEvidence } from "./evidenceJournal";
import { evidenceDayRows, evidenceEdgeRows, FIXTURE_DAY, FIXTURE_TIMEZONE } from "./evidenceFixtures";

const build = (rows = evidenceDayRows) => buildEvidenceRecords(rows, FIXTURE_TIMEZONE);
const byId = (id: string, rows = [...evidenceDayRows, ...evidenceEdgeRows]) => build(rows).find((record) => record.id === id)!;

describe("attribution", () => {
  it("keeps the employee's own GitHub actions apart from automation and other people's actions", () => {
    expect(byId("pr-482")).toMatchObject({ title: "Client portal revisions", typeLabel: "Pull request opened", repository: "example/portal", attribution: { kind: "performed" } });
    // Pushes are filed under the commit's author, who may not have pushed.
    expect(byId("push-7").attribution).toMatchObject({ kind: "recorded", label: "Linked to you" });
    expect(byId("ci-91")).toMatchObject({ typeLabel: "Workflow success", attribution: { kind: "automated", label: "Automated" } });
    const merged = byId("pr-477").attribution;
    expect(merged).toMatchObject({ kind: "recorded", label: "On your pull request" });
    expect(merged.note).toContain("doesn’t show who took the action");
  });

  it("credits the employee with a file only when they attached it", () => {
    const attached = (origin?: string) => build([{ id: "f", source: "manual", title: "Handoff — completion evidence", metrics: { evidenceClass: "output_evidence", employeeAttached: true, fileName: "a.pdf", contentType: "application/pdf", sizeBytes: 10, ...(origin ? { origin } : {}) } }])[0]!;
    expect(attached("task_completion").attribution).toMatchObject({ kind: "performed", label: "Attached by you" });
    expect(attached("agent_evidence").attribution).toMatchObject({ kind: "recorded", label: "Attached by an agent" });
    expect(attached("admin_task_evidence").attribution).toMatchObject({ kind: "recorded", label: "Attached for you" });
    expect(attached().attribution).toMatchObject({ kind: "recorded", label: "Attached to your task" });
    // Whoever attached it, the file still opens.
    expect(attached("agent_evidence").attachment?.fileName).toBe("a.pdf");
  });

  it("reads the event from the title when an older server sends no metadata", () => {
    const [record] = build([{ id: "old", source: "github", title: "Workflow failure: Nightly" }]);
    expect(record).toMatchObject({ title: "Nightly", attribution: { kind: "automated" } });
  });

  it("follows the GoHighLevel relation and never assumes one", () => {
    const relation = (value: string | undefined, extra = {}) => build([{ id: "g", source: "ghl", title: "Call outbound", metrics: { relation: value, ...extra } }])[0]!.attribution.kind;
    expect(relation("performed")).toBe("performed");
    expect(relation("automation")).toBe("automated");
    expect(relation("shared_account")).toBe("recorded");
    expect(relation(undefined)).toBe("recorded");
    expect(relation("performed", { evidenceClass: "activity_observation" })).toBe("context");
  });

  it("never presents activity as completed work or passes on a productivity rating", () => {
    const day = byId("worktivity-day");
    expect(day).toMatchObject({ category: "activity", attribution: { kind: "context" }, activity: { totalMinutes: 372 } });
    expect(day.attribution.note).toContain("doesn’t confirm");
    expect(JSON.stringify(day)).not.toMatch(/productiv/i);
    expect(day.title).not.toContain("Preview Employee");
  });

  it("claims nothing for Loom beyond how the link arrived", () => {
    expect(byId("loom-1")).toMatchObject({ category: "recordings", attribution: { label: "Link added in Work OS" } });
    expect(build([{ id: "l", source: "loom", evidence_event_id: "e", title: "Clip" }])[0]!.attribution.label).toBe("Added automatically");
  });

  it("carries corrections forward and gives unknown sources a truthful fallback", () => {
    expect(byId("retracted-1").correction?.label).toBe("Retracted");
    expect(byId("pr-482").correction).toBeNull();
    expect(byId("unknown-1")).toMatchObject({ sourceLabel: "Field scanner", title: "Untitled record", stock: "other", time: { kind: "unknown" }, link: null });
    expect(byId("legacy-1")).toMatchObject({ sourceLabel: "Legacy import", time: { kind: "unknown" } });
  });
});

describe("time", () => {
  it("shows event time in the employee's timezone, not when the row was saved", () => {
    expect(evidenceTimeLabel(byId("screen-1"), FIXTURE_DAY, FIXTURE_TIMEZONE)).toBe("2:30 PM");
    expect(evidenceTimeLabel(byId("screen-1"), FIXTURE_DAY, "Africa/Accra")).toBe("7:30 PM");
  });

  it("does not print the synthetic noon stamp of a daily total", () => {
    expect(evidenceTimeLabel(byId("worktivity-day"), FIXTURE_DAY, FIXTURE_TIMEZONE)).toBe("All day");
  });

  it("names the date when a UTC-filed event happened the evening before", () => {
    expect(evidenceTimeLabel(byId("late-1"), FIXTURE_DAY, FIXTURE_TIMEZONE)).toMatch(/^December 20.*10:30 PM$/);
  });

  it("admits a missing or malformed time", () => {
    expect(evidenceTimeLabel(byId("legacy-1"), FIXTURE_DAY)).toBe("No time");
    expect(build([{ id: "x", source: "github", title: "T", event: { occurred_at: "soon" }, evidence_event_id: "e", created_at: "2026-12-21T10:00:00Z" }])[0]!.time.kind).toBe("unknown");
  });
});

describe("links and files", () => {
  it("only lets plain web links leave the app", () => {
    expect(safeEvidenceUrl("https://github.test/a")).toBe("https://github.test/a");
    for (const value of ["javascript:alert(1)", "file:///etc/passwd", "/api/work-os/evidence/1/file", "https://user:secret@host.test/", "data:text/html,x", "", null]) expect(safeEvidenceUrl(value)).toBeNull();
    expect(byId("unsafe-1").link).toBeNull();
  });

  it("exposes an attached file through its authenticated record, never as a link", () => {
    expect(byId("file-shot")).toMatchObject({ link: null, title: "Prepare the client handoff", attachment: { fileName: "handoff-checklist.png", url: "/api/work-os/evidence/file-shot/file" }, task: { id: "task-handoff" } });
  });

  it("accepts a task relation as an object or a one-item array", () => {
    expect(byId("agent-1").task).toEqual({ id: "task-handoff", title: "Prepare the client handoff" });
  });
});

describe("order, search, and counts", () => {
  it("numbers records by the day, whatever the sort, filter, or arrival order", () => {
    const numbers = (records: ReturnType<typeof build>) => Object.fromEntries(records.map((record) => [record.id, record.number]));
    const all = build();
    expect(numbers(build([...evidenceDayRows].reverse()))).toEqual(numbers(all));
    for (const record of arrangeEvidence(searchEvidence(all, "portal"), "work", "newest")) expect(record.number).toBe(numbers(all)[record.id]);
  });

  it("keeps undated records after timed ones in both directions", () => {
    const all = build([...evidenceDayRows, ...evidenceEdgeRows]);
    for (const order of ["newest", "oldest"] as const) {
      const kinds = arrangeEvidence(all, "all", order).map((record) => record.time.kind);
      expect(kinds.lastIndexOf("at")).toBeLessThan(kinds.indexOf("all-day"));
      expect(kinds.indexOf("all-day")).toBeLessThan(kinds.indexOf("unknown"));
    }
    expect(arrangeEvidence(all, "all", "newest")[0]!.id).toBe("ci-91");
  });

  it("collapses repeated rows and drops rows without an id", () => {
    expect(build([evidenceDayRows[0]!, evidenceDayRows[0]!, { source: "github", title: "No id" }])).toHaveLength(1);
    expect(buildEvidenceRecords(null)).toEqual([]);
  });

  it("searches titles, summaries, sources, tasks, and files, and counts what it found", () => {
    const all = build();
    expect(searchEvidence(all, "validation").map((record) => record.id)).toEqual(["push-7"]);
    expect(searchEvidence(all, "  LOOM ").map((record) => record.id)).toEqual(["loom-1"]);
    expect(searchEvidence(all, "handoff-checklist.png").map((record) => record.id)).toEqual(["file-shot"]);
    expect(searchEvidence(all, "github sign-in")).toHaveLength(2);
    const counts = countEvidence(all);
    expect(counts).toEqual({ all: 11, work: 8, recordings: 1, activity: 2 });
    expect(counts.work + counts.recordings + counts.activity).toBe(counts.all);
  });
});
