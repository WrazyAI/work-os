/**
 * What first-run setup reads from the person's record, and what it writes back.
 * The steps on screen are fewer than the ones the server keeps, so a draft from
 * either version of setup opens in the other.
 */
import type { OnboardingData } from "../types";
import { createCoalescedDraftQueue } from "../onboardingDraftState";
import { SETUP_STEPS, breaksFit, issuesFor, itemsFor, type Form, type SaveState, type SetupStep } from "./setup";
import { formFrom, isConflict, keptSpecialties } from "./useSetupCheck";

const KEPT_AS: Record<SetupStep, string> = { you: "seen", work: "understood", week: "prepared", privacy: "safe" };
const OPENS_AT: Record<string, SetupStep> = { seen: "you", understood: "work", profile: "work", prepared: "week", safe: "privacy" };

export function firstRunForm(data: OnboardingData, deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone): Form {
  const form = formFrom(data), { employeeRequirements: has, draft, organizationSetup, providerPrefill } = data;
  const fresh = !draft.updatedAt;
  return {
    ...form,
    name: draft.preferredName || form.name,
    // The line of work was worked out from their role. Its list comes with it.
    items: fresh && !form.items.length ? itemsFor(form.archetypeId) : form.items,
    // "UTC" is what the server says when nobody has said anything.
    timezone: fresh && form.timezone === "UTC" && !organizationSetup.officialSchedule && !providerPrefill.nifty.timezone ? deviceZone || form.timezone : form.timezone,
    consent: has.consentProvided && has.screenshotConsentProvided && has.privacyAcknowledged,
  };
}

/** Where to carry on: the step they left, or an earlier one that lost an answer. */
export function resumeAt(data: OnboardingData, form: Form): { step: SetupStep; done: SetupStep[]; resumed: boolean } {
  const left = SETUP_STEPS.indexOf(OPENS_AT[data.draft.step] ?? "you");
  const gap = SETUP_STEPS.findIndex((step) => issuesFor(step, form, true).length > 0);
  const at = gap >= 0 ? Math.min(left, gap) : left;
  return { step: SETUP_STEPS[at]!, done: SETUP_STEPS.slice(0, at), resumed: at > 0 };
}

/** The first page still to place, so nothing is remembered as done that isn't. */
export const stepToKeep = (done: SetupStep[]) => KEPT_AS[SETUP_STEPS.find((step) => !done.includes(step)) ?? "privacy"];

const list = (text: string) => [...new Set(text.split(/[,\n]/).map((each) => each.trim()).filter(Boolean))].slice(0, 30);

/** Half-given answers are left out: the server refuses a whole draft for one of them. */
export function draftBody(form: Form, step: string, data: OnboardingData): Record<string, unknown> {
  const flexible = form.arrangement === "flexible";
  const week = form.days.length > 0 && (flexible || (form.start !== "" && form.end !== "" && form.start !== form.end && breaksFit(form)));
  const work = form.archetypeId !== "" && (form.archetypeId !== "custom" || form.customRole.trim() !== "");
  return {
    step,
    preferredName: form.name.trim(), email: form.email.trim(), language: data.profile.language,
    ...(form.timezone.trim() && { timezone: form.timezone }),
    ...(week && { schedule: { arrangement: form.arrangement, daysOfWeek: form.days, shiftStart: flexible ? null : form.start, shiftEnd: flexible ? null : form.end, breaks: flexible ? [] : form.breaks } }),
    notifications: { desktopEnabled: form.notifications },
    privacy: { sensitiveAppExclusions: list(form.exclusions) },
    workPreferences: {
      ...(work && { archetypeId: form.archetypeId, customRoleTitle: form.archetypeId === "custom" ? form.customRole.trim() : "", specialtyIds: keptSpecialties(form, data), items: form.items }),
      voiceUpdatesEnabled: form.voice, githubUsername: data.profile.workPreferences.githubUsername,
    },
  };
}

/** The one request that records an agreement. Only ever built after they gave it. */
export function submission(form: Form, data: OnboardingData): Record<string, unknown> {
  if (!form.consent) throw new Error("Setup can't be sent without an agreement.");
  const body = draftBody(form, "safe", data);
  return { ...body, privacy: { ...(body.privacy as object), screenshotAnalysisConsent: true }, acceptTrackingConsent: true, privacyNoticeAcknowledged: true };
}

export type Saved = OnboardingData | { queued: true } | void;
/** Enough of a draft to tell whether the server's copy is one this computer sent. */
const mark = (body: Record<string, unknown>) => {
  const { timezone, schedule, privacy, workPreferences } = body as { timezone?: string; schedule?: unknown; privacy: unknown; workPreferences: { archetypeId?: string; customRoleTitle?: string; specialtyIds?: string[]; items?: { label: string }[]; voiceUpdatesEnabled: boolean } };
  const { archetypeId, customRoleTitle, specialtyIds, items, voiceUpdatesEnabled } = workPreferences;
  return JSON.stringify([timezone, schedule, privacy, archetypeId, customRoleTitle, specialtyIds, items?.map((item) => item.label), voiceUpdatesEnabled]);
};

/**
 * Saves drafts one at a time, newest last. A draft held for later is sent by the
 * app when it is back online, which moves the record on without this knowing.
 * The next save then looks like a change from another device, so before saying
 * that, it checks whether the newer record is simply its own.
 */
export function createDraftSaver(io: { save: (body: Record<string, unknown>) => Promise<Saved>; reload: () => Promise<OnboardingData>; state: (state: SaveState) => void }, start: number) {
  let revision = start, held: string | null = null, last: SaveState = "saved";
  const say = (state: SaveState) => { last = state; io.state(state); };
  const send = async (body: Record<string, unknown>, again = false): Promise<void> => {
    try {
      // A key belongs to one set of answers: the server answers a repeat without reading it.
      const saved = await io.save({ ...body, revision, clientMutationKey: crypto.randomUUID() });
      if (saved && "queued" in saved) { held = mark(body); return say("offline"); }
      if (saved) revision = saved.draft.revision;
      held = null; say("saved");
    } catch (error) {
      if (!isConflict(error)) return say("failed");
      const sent = held, latest = sent && !again ? await io.reload().catch(() => null) : null;
      if (!latest || mark(draftBody(formFrom(latest), "", latest)) !== sent) return say("conflict");
      revision = latest.draft.revision; held = null;
      return send(body, true);
    }
  };
  const queue = createCoalescedDraftQueue(async (body: Record<string, unknown>) => { say("saving"); await send(body); });
  return {
    /** Settles once this, or something newer, has been dealt with. */
    save: async (body: Record<string, unknown>) => { await queue.enqueue(body); return last; },
    revision: () => revision,
    /** The record was read again on purpose. */
    adopt: (next: number) => { revision = next; held = null; say("saved"); },
  };
}
