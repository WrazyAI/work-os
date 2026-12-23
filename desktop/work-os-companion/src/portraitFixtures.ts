import { PORTRAIT_STARTER, portraitSubjectKey, type PortraitConfig, type PortraitRecord } from "@wrazy/work-os-shared/portrait";
import { ApiRequestError } from "./api";
import type { PortraitTransport } from "./portraits";

/** Synthetic portraits for the dev-only previews. They belong to made-up
 * people, live in this tab's memory, and never reach a server or a build. */
const SAMPLES: Record<string, Partial<PortraitConfig>> = import.meta.env?.DEV ? {
  "p-1": { hair: "Curls", skin: "chestnut", earrings: "Drops", paper: "lime" },
  "p-2": { hair: "Sweep", skin: "sand", glasses: "Round", shirt: "charcoal", paper: "apricot" },
  "p-3": { hair: "Long", ink: "brown", skin: "peach", shirt: "cream", paper: "lilac" },
  "p-4": { hair: "Crop", skin: "walnut", beard: "Full", glasses: "Round", paper: "sky" },
  "p-5": { hair: "Bun", skin: "honey", glasses: "Round", shirt: "charcoal", paper: "butter" },
  "p-6": { hair: "Sweep", skin: "caramel", beard: "Full", shirt: "cream", paper: "mint" },
  "p-admin": { hair: "Coils", skin: "mahogany", smile: "Grin", shirt: "pine", paper: "butter" },
  "debug-person-1": { hair: "Coils", skin: "mahogany", smile: "Grin", shirt: "pine", paper: "butter" },
  // The payroll study has its own made-up roster.
  "fixture-payroll-person": { hair: "Coils", skin: "chestnut", earrings: "Hoops", paper: "lilac" },
  "sample-1": { hair: "Coils", skin: "chestnut", earrings: "Hoops", paper: "lilac" },
  "sample-2": { hair: "Crop", skin: "honey", beard: "Moustache", paper: "sky" },
  "sample-4": { hair: "Sweep", skin: "sand", glasses: "Round", shirt: "charcoal", paper: "apricot" },
} : {};
const VIEWERS = new Set(["p-admin", "debug-person-1"]);

const records = new Map<string, PortraitRecord>(Object.entries(SAMPLES).map(([id, sample]) => [
  portraitSubjectKey({ personId: id }), { config: { ...PORTRAIT_STARTER, ...sample }, revision: 1 },
]));

/** `?portraits=slow|error|unavailable|fail|conflict` holds one state open. */
const scenario = () => typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("portraits");
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let conflicted = false;

export const portraitFixtureTransport: PortraitTransport = {
  load: async (scope) => {
    const state = scenario();
    if (state === "slow") await pause(1_500);
    if (state === "error") throw new ApiRequestError("Portraits could not be read.", 500, true);
    const entries = (kind: "person" | "member") => Object.fromEntries([...records]
      .filter(([key]) => key.startsWith(`${kind}:`))
      .map(([key, record]) => [key.slice(kind.length + 1), record]));
    const people = entries("person");
    const [viewer, mine] = Object.entries(people).find(([id]) => VIEWERS.has(id)) ?? [null, null];
    return { scope, available: state !== "unavailable", self: mine?.config ?? null, selfSubject: viewer ? { personId: viewer } : null, selfPicture: "portrait", choices: {}, photos: {}, people: state === "unavailable" ? {} : people, members: entries("member") };
  },
  photos: async () => ({}),
  save: async (_scope, { subject, expectedRevision, config }) => {
    const state = scenario();
    const key = portraitSubjectKey(subject);
    await pause(state === "slow" ? 2_500 : 250);
    if (state === "fail") throw new ApiRequestError("Failed to fetch", null, true);
    const current = records.get(key) ?? { config: null, revision: 0 };
    if (state === "conflict" && !conflicted) {
      conflicted = true;
      records.set(key, { config: { ...PORTRAIT_STARTER, hair: "Bob", paper: "pink" }, revision: current.revision + 1 });
    }
    const latest = records.get(key) ?? current;
    if (latest.revision !== expectedRevision) {
      throw new ApiRequestError("This portrait was changed by someone else.", 409, false, true, "portrait_changed", { current: latest });
    }
    const portrait = { config, revision: expectedRevision + 1 };
    records.set(key, portrait);
    return { subject, portrait, own: "personId" in subject && VIEWERS.has(subject.personId) };
  },
};
