import { describe, expect, it } from "vitest";
import { peoplePreview } from "./PeoplePreview";

describe("Concerns preview", () => {
  const preview = peoplePreview("dense", () => {});

  it("scopes concerns without changing the queue totals or other views", () => {
    const all = preview.concerns({ status: "pending" });
    const first = all.concerns[0];
    const filtered = preview.concerns({
      status: "pending", personId: first.personId, kind: first.kind,
      from: first.concernDate, q: first.personName?.toUpperCase(),
    });
    expect(filtered.concerns).toContainEqual(first);
    expect(filtered.counts.filtered).toBe(filtered.concerns.length);
    expect(filtered.concerns.length).toBeLessThan(all.concerns.length);
    expect(preview.concerns({ status: "pending", q: "no such person" }).concerns).toEqual([]);
    expect(preview.concerns({ status: "pending" }).counts).toEqual(all.counts);
  });

  it.each(["empty", "sparse"])("has no invented concerns for %s data", state => {
    const fixture = peoplePreview(state, () => {});
    expect(fixture.concerns({ status: "pending" }).concerns).toEqual([]);
    expect(fixture.concerns({ status: "resolved" }).concerns).toEqual([]);
  });
});
