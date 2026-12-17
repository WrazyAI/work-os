import { describe, expect, it } from "vitest";
import { filterAudits, findingsFor, ledgerSamples, periodText, projectedDays, total } from "./ledgerSamples";

describe("Payroll ledger preview", () => {
  const rows = ledgerSamples("2026-12-17");

  it.each(["2026-01-01", "2026-02-16", "2026-03-01", "2028-03-01", "2026-12-31"])("uses closed periods as of %s", today => {
    const audits = ledgerSamples(today);
    expect(new Set(audits.map(row => row.name + row.from)).size).toBe(audits.length);
    for (const audit of audits) {
      expect(audit.payDate <= today).toBe(true);
      expect(audit.through < audit.payDate).toBe(true);
      expect(audit.days.length === 0).toBe(["Failed", "Analyzing"].includes(audit.status));
      for (const day of audit.days) {
        expect(day.date >= audit.from && day.date <= audit.through).toBe(true);
        const m = day.minutes;
        expect(m.recorded).toBe(m.recommended + m.break + m.outside + m.inactivity);
        expect(m.approved).toBe(audit.status === "Approved" ? m.recommended : 0);
      }
    }
  });

  it("combines employee, status and inclusive overlapping date filters", () => {
    expect(periodText(rows[0])).toBe("December 1–15, 2026");
    expect(filterAudits(rows, "  ADA ", "Needs review", "2026-12-15", "")).toEqual([rows[0]]);
    expect(filterAudits(rows, "", "", "", "2026-11-30")).toHaveLength(4);
    expect(filterAudits(rows, "", "Failed", "2026-12-16", "")).toHaveLength(0);
  });

  it("projects rejected time once and leaves approved snapshots alone", () => {
    const [audit, approved] = rows;
    const [first, second] = findingsFor(audit);
    const original = total(audit.days, "recommended");
    const decisions = { [first.date]: "Reject", [second.date]: "Approve" } as const;
    const projection = projectedDays(audit, decisions);
    expect(total(projection, "recommended")).toBe(original - first.minutes);
    expect(total(projection, "manualExcluded")).toBe(first.minutes);
    expect(total(audit.days, "recommended")).toBe(original);
    expect(projectedDays(approved, decisions)).toEqual(approved.days);
    expect(findingsFor(approved)).toEqual([]);
  });

  it("limits a structural correction to the affected day", () => {
    const audit = rows[4];
    const [flag] = findingsFor(audit);
    expect(flag.correction).toBe(true);
    for (const decision of ["keep_recorded", "exclude_day", "mark_leave"] as const) {
      const next = projectedDays(audit, { [flag.date]: decision });
      expect(total(next, "manualExcluded")).toBe(decision === "keep_recorded" ? 0 : flag.minutes);
      expect(total(next, "recommended") + total(next, "manualExcluded")).toBe(total(audit.days, "recommended"));
    }
  });

  it("keeps a rebuilding revision out of the ledger and the reader", () => {
    const [row] = ledgerSamples("2026-12-17", true);
    expect(row.status).toBe("Analyzing");
    expect(row.revision).toBeGreaterThan(0);
    expect(row.days).toEqual([]);
    expect(findingsFor(row)).toEqual([]);
  });
});
