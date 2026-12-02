import { describe, expect, it } from "vitest";
import { auditRequestKey, pageAfterAuditStart } from "./PayrollPage";

const window = { personId: "person-a", from: "2026-11-01", through: "2026-11-10" };

describe("native audit submission", () => {
  it("reuses one request key while the same employee and window retry is pending", () => {
    const first = auditRequestKey(null, window);
    expect(first).toEqual({ ...window, key: expect.any(String) });
    expect(auditRequestKey(first, window)).toEqual(first);
  });

  it("issues a new key when the employee, start or end changes", () => {
    const previous = auditRequestKey(null, window);
    for (const changed of [
      { ...window, personId: "person-b" },
      { ...window, from: "2026-11-02" },
      { ...window, through: "2026-11-11" },
    ]) {
      const next = auditRequestKey(previous, changed);
      expect(next.key).not.toBe(previous.key);
      expect(next).toMatchObject(changed);
    }
    expect(auditRequestKey(null, window).key).not.toBe(previous.key);
  });
});

describe("after an audit starts", () => {
  const started = { reviewId: "review-1", personId: "person-a", name: "Ada", payDate: "2026-12-01" };

  it("moves the list to the audit's own pay date so going back shows it", () => {
    const next = pageAfterAuditStart({ payDate: "2026-12-16", tab: "audits" }, started);
    expect(next.payDate).toBe("2026-12-01");
    expect(next.resetCursors).toBe(true);
    expect(next.tab).toBe("audits");
    expect(next.selection).toEqual({ reviewId: "review-1", personId: "person-a", name: "Ada", payDate: "2026-12-01" });
  });

  it("keeps the current page only when the pay date and the Audits tab both stay", () => {
    const next = pageAfterAuditStart({ payDate: "2026-12-01", tab: "audits" }, started);
    expect(next.payDate).toBe("2026-12-01");
    expect(next.resetCursors).toBe(false);
  });

  it("resets paging when the audit moves the page from Records to Audits on the same pay date", () => {
    const next = pageAfterAuditStart({ payDate: "2026-12-01", tab: "records" }, started);
    expect(next.payDate).toBe("2026-12-01");
    expect(next.tab).toBe("audits");
    expect(next.resetCursors).toBe(true);
  });
});
