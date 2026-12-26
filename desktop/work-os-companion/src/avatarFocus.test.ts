import { describe, expect, it } from "vitest";
import { requestedRecapId } from "./avatarFocus";

describe("View in app from floating Otto", () => {
  it("names the recap its card asked for", () => {
    expect(requestedRecapId({ recapId: "recap-1" })).toBe("recap-1");
  });

  it("opens the list when no usable recap was named", () => {
    for (const payload of [undefined, null, "recap-1", {}, { recapId: "" }, { recapId: 4 }]) expect(requestedRecapId(payload)).toBeNull();
  });
});
