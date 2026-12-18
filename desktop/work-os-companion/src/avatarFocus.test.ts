import { describe, expect, it } from "vitest";
import { avatarOpenFocusRequest, dedicatedRecapsTarget } from "./avatarFocus";

describe("floating companion recap focus requests", () => {
  it("requests the unapproved queue only when the reminder asks for it", () => {
    expect(avatarOpenFocusRequest({ unapprovedRecaps: true })).toEqual({ unapprovedRecaps: true, openRecapsPage: false });
    expect(avatarOpenFocusRequest({ unapprovedRecaps: false })).toEqual({ unapprovedRecaps: false, openRecapsPage: false });
    expect(avatarOpenFocusRequest({})).toEqual({ unapprovedRecaps: false, openRecapsPage: false });
  });

  it("asks for the dedicated Recaps page only when View in app does", () => {
    const request = avatarOpenFocusRequest({ openRecapsPage: true });
    expect(request).toEqual({ unapprovedRecaps: false, openRecapsPage: true });
    expect(dedicatedRecapsTarget({ request, role: "admin", personId: "person-1" })).toEqual({
      section: "tasks",
      focus: { taskRecordView: "recaps", personId: "person-1" },
    });
    expect(dedicatedRecapsTarget({ request, role: "admin", personId: null })).toEqual({
      section: "tasks",
      focus: { taskRecordView: "recaps" },
    });
  });

  it("keeps non-administrators and the unapproved reminder on the in-app stream", () => {
    const viewInApp = avatarOpenFocusRequest({ openRecapsPage: true });
    expect(dedicatedRecapsTarget({ request: viewInApp, role: "employee", personId: "person-1" })).toBeNull();
    expect(dedicatedRecapsTarget({ request: viewInApp, role: "manager", personId: "person-1" })).toBeNull();
    const reminder = avatarOpenFocusRequest({ unapprovedRecaps: true });
    expect(dedicatedRecapsTarget({ request: reminder, role: "admin", personId: "person-1" })).toBeNull();
  });

  it("fails closed for missing or malformed payloads from older windows", () => {
    expect(avatarOpenFocusRequest(undefined)).toEqual({ unapprovedRecaps: false, openRecapsPage: false });
    expect(avatarOpenFocusRequest(null)).toEqual({ unapprovedRecaps: false, openRecapsPage: false });
    expect(avatarOpenFocusRequest("unapprovedRecaps:true")).toEqual({ unapprovedRecaps: false, openRecapsPage: false });
    expect(avatarOpenFocusRequest({ unapprovedRecaps: "true", openRecapsPage: "true" })).toEqual({
      unapprovedRecaps: false,
      openRecapsPage: false,
    });
  });
});
