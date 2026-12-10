import { describe, expect, it } from "vitest";
import { avatarOpenFocusRequest } from "./avatarFocus";

describe("floating companion recap focus requests", () => {
  it("requests the unapproved queue only when the reminder asks for it", () => {
    expect(avatarOpenFocusRequest({ unapprovedRecaps: true })).toEqual({ unapprovedRecaps: true });
    expect(avatarOpenFocusRequest({ unapprovedRecaps: false })).toEqual({ unapprovedRecaps: false });
    expect(avatarOpenFocusRequest({})).toEqual({ unapprovedRecaps: false });
  });

  it("fails closed for missing or malformed payloads from older windows", () => {
    expect(avatarOpenFocusRequest(undefined)).toEqual({ unapprovedRecaps: false });
    expect(avatarOpenFocusRequest(null)).toEqual({ unapprovedRecaps: false });
    expect(avatarOpenFocusRequest("unapprovedRecaps:true")).toEqual({ unapprovedRecaps: false });
    expect(avatarOpenFocusRequest({ unapprovedRecaps: "true" })).toEqual({ unapprovedRecaps: false });
  });
});
