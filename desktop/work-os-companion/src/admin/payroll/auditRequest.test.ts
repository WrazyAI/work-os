import { describe, expect, it } from "vitest";
import { findOnAnyPage } from "./api";
import { auditRequestKey } from "./NewPayrollAudit";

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

describe("finding an existing audit", () => {
  const pages: Record<string, { items: string[]; nextCursor: string | null; total: number }> = {
    start: { items: ["a", "b"], nextCursor: "2", total: 4 }, 2: { items: ["c", "d"], nextCursor: null, total: 4 },
  };
  it("looks past the first page and stops at the match", async () => {
    const asked: Array<string | null> = [];
    const read = async (cursor: string | null) => { asked.push(cursor); return pages[cursor ?? "start"]!; };
    expect(await findOnAnyPage(read, (row) => row === "c", "stuck")).toBe("c");
    expect(await findOnAnyPage(read, (row) => row === "z", "stuck")).toBeNull();
    asked.length = 0;
    await findOnAnyPage(read, (row) => row === "a", "stuck");
    expect(asked).toEqual([null]);
  });
  it("stops with an error when the server repeats a page", async () => {
    await expect(findOnAnyPage(async () => ({ items: ["a"], nextCursor: "same", total: 9 }), () => false, "stuck")).rejects.toThrow("stuck");
  });
});
