import { describe, expect, it, vi } from "vitest";
import { DEFAULT_DEBUG_SCENARIO, applyOnboardingScenario } from "../scenarios";
import type { OnboardingData } from "../types";
import { authFailure } from "./authFailure";
import { createDraftSaver, draftBody, firstRunForm, resumeAt, stepToKeep, submission, type Saved } from "./firstRunDraft";
import { withArchetype, type SaveState } from "./setup";

const complete = applyOnboardingScenario(null, { ...DEFAULT_DEBUG_SCENARIO, enabled: true, onboardingState: "complete" })!;
const record = (draft: Partial<OnboardingData["draft"]> = {}, given = false): OnboardingData => ({
  ...complete, onboardingRequired: true, catalog: { ...complete.catalog, customSpecialties: true }, draft: { step: "seen", updatedAt: null, revision: 0, ...draft },
  employeeRequirements: { ...complete.employeeRequirements, consentProvided: given, screenshotConsentProvided: given, privacyAcknowledged: given },
});
const form = firstRunForm(record());

describe("what first-run setup reads and writes", () => {
  it("never has the agreement given for someone", () => {
    expect(form.consent).toBe(false);
    expect(firstRunForm(record({}, true)).consent).toBe(true);
    expect(() => submission(form, record())).toThrow();
    expect(JSON.stringify(draftBody({ ...form, consent: true }, "safe", record()))).not.toMatch(/consent|acknowledged/i);
  });
  it("sends the agreement with the finished setup", () => {
    expect(submission({ ...form, consent: true }, record())).toMatchObject({ step: "safe", acceptTrackingConsent: true, privacyNoticeAcknowledged: true, privacy: { screenshotAnalysisConsent: true } });
  });
  it("opens a draft from either version of setup where it was left", () => {
    const at = (step: string) => resumeAt(record({ step, updatedAt: "2026-12-01T09:00:00Z" }), form).step;
    expect([at("seen"), at("understood"), at("profile"), at("prepared"), at("safe")]).toEqual(["you", "work", "work", "week", "privacy"]);
    expect(resumeAt(record(), form)).toMatchObject({ step: "you", resumed: false });
    expect(resumeAt(record({ step: "safe" }), { ...form, days: [] })).toMatchObject({ step: "week", done: ["you", "work"] });
    expect([stepToKeep([]), stepToKeep(["you"]), stepToKeep(["you", "work"]), stepToKeep(["you", "work", "week"]), stepToKeep(["work"])]).toEqual(["seen", "understood", "prepared", "safe", "seen"]);
  });
  it("keeps a name that was typed and not yet sent", () => expect(firstRunForm(record({ updatedAt: "2026-12-01T09:00:00Z", preferredName: "Sam" })).name).toBe("Sam"));
  it("leaves half an answer out, so the rest is still saved", () => {
    const body = draftBody({ ...withArchetype(form, "custom"), customRole: " ", start: "", timezone: "" }, "seen", record());
    expect(body).not.toHaveProperty("schedule"); expect(body).not.toHaveProperty("timezone");
    expect(body.workPreferences).not.toHaveProperty("archetypeId");
    expect(draftBody({ ...form, breaks: [{ start: "03:00", end: "03:30" }] }, "seen", record())).not.toHaveProperty("schedule");
  });
  it("sends own specialties only to a server that keeps them", () => {
    const own = { ...withArchetype(form, "custom"), customRole: "Stage manager", specialtyIds: ["custom:Rigging"] };
    expect(draftBody(own, "seen", record()).workPreferences).toMatchObject({ specialtyIds: ["custom:Rigging"] });
    const older = { ...record(), catalog: { ...complete.catalog, customSpecialties: undefined } };
    expect(draftBody(own, "seen", older).workPreferences).toMatchObject({ specialtyIds: [] });
  });
});

describe("saving a draft", () => {
  const body = draftBody(form, "understood", record());
  const conflict = Object.assign(new Error("This onboarding draft changed on another device."), { status: 409 });
  const rig = (answers: (() => Promise<Saved>)[], server = record()) => {
    const states: SaveState[] = [], save = vi.fn((_: Record<string, unknown>) => answers.shift()!()), reload = vi.fn(async () => server);
    return { states, save, reload, saver: createDraftSaver({ save, reload, state: (state) => states.push(state) }, 3) };
  };
  it("follows the server's count, with a new key each time", async () => {
    const { saver, save, states } = rig([async () => record({ revision: 4 }), async () => record({ revision: 5 })]);
    await saver.save(body); await saver.save(body);
    expect(save.mock.calls.map(([sent]) => sent.revision)).toEqual([3, 4]);
    expect(save.mock.calls[0]![0].clientMutationKey).not.toBe(save.mock.calls[1]![0].clientMutationKey);
    expect(saver.revision()).toBe(5); expect(states.at(-1)).toBe("saved");
  });
  it("tells a change from elsewhere from a failure", async () => {
    expect(await rig([() => Promise.reject(conflict)]).saver.save(body)).toBe("conflict");
    expect(await rig([() => Promise.reject(new Error("down"))]).saver.save(body)).toBe("failed");
  });
  it("carries on after its own held draft was sent for it", async () => {
    const { saver, save } = rig([async () => ({ queued: true }), () => Promise.reject(conflict), async () => record({ revision: 5 })], record({ revision: 4, updatedAt: "2026-12-01T09:00:00Z" }));
    expect(await saver.save(body)).toBe("offline");
    expect(await saver.save({ ...body, preferredName: "Sam" })).toBe("saved");
    expect(save.mock.calls.map(([sent]) => sent.revision)).toEqual([3, 3, 4]);
  });
  it("doesn't take someone else's newer draft for its own", async () => {
    const other = record({ revision: 9, updatedAt: "2026-12-01T09:00:00Z" });
    const { saver } = rig([async () => ({ queued: true }), () => Promise.reject(conflict)], { ...other, profile: { ...other.profile, timezone: "Asia/Tokyo" } });
    await saver.save(body);
    expect(await saver.save(body)).toBe("conflict");
  });
});

describe("why signing in stopped", () => {
  it("says what the person can do about it", () => {
    expect(authFailure(new Error("Could not open the browser: no handler"), "browser", true)).toBe("browser");
    expect(authFailure(new Error("Desktop authorization state did not match."), "approval", true)).toBe("mismatch");
    expect(authFailure(new Error("authorization code is invalid or expired"), "approval", true)).toBe("expired");
    expect(authFailure(new TypeError("Failed to fetch"), "approval", false)).toBe("offline");
    expect(authFailure(new TypeError("Failed to fetch"), "approval", true)).toBe("server");
  });
});
