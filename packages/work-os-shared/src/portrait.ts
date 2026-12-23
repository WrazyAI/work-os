/** The illustrated portrait contract.
 *
 * A portrait is a small set of stable keys an administrator chose for one
 * employee. It is never inferred: a person without a configuration has no
 * portrait, and every surface keeps its existing photo or initials.
 *
 * Keys are stored, never palette positions, so a palette can be reordered or
 * retuned without changing anyone's saved appearance. */

export const PORTRAIT_VERSION = 1 as const;

export const PORTRAIT_PALETTES = {
  skin: { walnut: "#673d30", chestnut: "#90492e", mahogany: "#ad6341", caramel: "#ca8050", honey: "#dc9965", sand: "#efaf78", peach: "#f5bf9a", ivory: "#ffdac0" },
  ink: { black: "#201e1b", espresso: "#513528", brown: "#855033", copper: "#b85d32", gold: "#dda94b", silver: "#acaca4", snow: "#f6f2e6", plum: "#814477" },
  shirt: { cobalt: "#354ce1", charcoal: "#242521", cream: "#fffdf1", pine: "#167760", coral: "#fa623d", rose: "#db5989", violet: "#7852be", denim: "#3778ac" },
  paper: { lime: "#d6fc72", apricot: "#ffd2bd", lilac: "#dad8ff", sky: "#a7dafa", butter: "#ffe39b", mint: "#c9e9c4", pink: "#fbc2cb", stone: "#e2dfd7" },
} as const;

export const PORTRAIT_FEATURES = {
  hair: ["Curls", "Crop", "Sweep", "Bob", "Long", "Bun", "Coils", "Bald"],
  face: ["Oval", "Round", "Square"],
  smile: ["Smile", "Grin", "Neutral"],
  beard: ["None", "Moustache", "Goatee", "Full"],
  glasses: ["None", "Round", "Square", "Sun"],
  earrings: ["None", "Studs", "Hoops", "Drops"],
} as const;

export type PortraitPalette = keyof typeof PORTRAIT_PALETTES;
export type PortraitFeature = keyof typeof PORTRAIT_FEATURES;
export type PortraitField = PortraitPalette | PortraitFeature;

export type PortraitAppearance = {
  [K in PortraitPalette]: keyof typeof PORTRAIT_PALETTES[K] & string;
} & {
  [K in PortraitFeature]: typeof PORTRAIT_FEATURES[K][number];
};

export type PortraitConfig = { version: typeof PORTRAIT_VERSION } & PortraitAppearance;

export const PORTRAIT_FIELDS = [
  "hair", "ink", "beard", "skin", "face", "smile", "glasses", "earrings", "shirt", "paper",
] as const satisfies readonly PortraitField[];

/** The blank page the editor opens on when an administrator chooses to draw a
 * portrait. It is the same for everyone and is saved only on an explicit Save. */
export const PORTRAIT_STARTER: PortraitConfig = Object.freeze({
  version: PORTRAIT_VERSION,
  hair: "Crop", ink: "black", beard: "None", skin: "caramel", face: "Oval", smile: "Smile",
  glasses: "None", earrings: "None", shirt: "cobalt", paper: "stone",
});

/** What a decorative choice falls back to when a stored one is no longer
 * offered. Hair, hair colour, skin, and face shape have no fallback: guessing
 * at someone's features is worse than showing their photo or initials. */
const DECORATIVE_FALLBACK: Partial<PortraitAppearance> = {
  beard: "None", smile: "Neutral", glasses: "None", earrings: "None", shirt: "charcoal", paper: "stone",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export function isPortraitPalette(field: PortraitField): field is PortraitPalette {
  return Object.hasOwn(PORTRAIT_PALETTES, field);
}

/** Every value a field accepts, in display order. */
export function portraitChoices(field: PortraitField): readonly string[] {
  return isPortraitPalette(field) ? Object.keys(PORTRAIT_PALETTES[field]) : PORTRAIT_FEATURES[field];
}

const offers = (field: PortraitField, value: unknown): value is string =>
  typeof value === "string" && portraitChoices(field).includes(value);

export type PortraitParseResult =
  | { ok: true; config: PortraitConfig }
  | { ok: false; error: string };

/** The write contract: exactly the known keys with offered values. */
export function parsePortraitConfig(value: unknown): PortraitParseResult {
  if (!isRecord(value)) return { ok: false, error: "portrait must be an object" };
  if (value.version !== PORTRAIT_VERSION) return { ok: false, error: "portrait version is not supported" };
  const unknown = Object.keys(value).find((key) => key !== "version" && !(PORTRAIT_FIELDS as readonly string[]).includes(key));
  if (unknown !== undefined) return { ok: false, error: "portrait has an unknown option" };
  const config: Record<string, unknown> = { version: PORTRAIT_VERSION };
  for (const field of PORTRAIT_FIELDS) {
    if (!offers(field, value[field])) return { ok: false, error: `portrait ${field} is not an available choice` };
    config[field] = value[field];
  }
  return { ok: true, config: config as PortraitConfig };
}

/** The read contract: tolerant of an older or partly unknown record, and null
 * whenever the person's features cannot be drawn as they were chosen. */
export function normalizePortraitConfig(value: unknown): PortraitConfig | null {
  if (!isRecord(value) || value.version !== PORTRAIT_VERSION) return null;
  const config: Record<string, unknown> = { version: PORTRAIT_VERSION };
  for (const field of PORTRAIT_FIELDS) {
    const choice = offers(field, value[field]) ? value[field] : DECORATIVE_FALLBACK[field];
    if (choice === undefined) return null;
    config[field] = choice;
  }
  return config as PortraitConfig;
}

export function samePortrait(left: PortraitConfig | null, right: PortraitConfig | null): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  return PORTRAIT_FIELDS.every((field) => left[field] === right[field]);
}

/* --- Directory ----------------------------------------------------------- */

/** Who a portrait belongs to: the employee record, or the membership while the
 * account has no employee record yet. */
export type PortraitSubject = { personId: string } | { membershipId: string };

/** What a person chose to show. "portrait" is also the default, and then means
 * the portrait when there is one, their uploaded photo, or initials. */
export const PICTURE_CHOICES = ["portrait", "photo", "initials"] as const;
export type PictureChoice = typeof PICTURE_CHOICES[number];
export type PictureOverride = Exclude<PictureChoice, "portrait">;
export const isPictureChoice = (value: unknown): value is PictureChoice =>
  (PICTURE_CHOICES as readonly unknown[]).includes(value);

export type PortraitRecord = {
  config: PortraitConfig | null;
  /** The revision a save must name. Zero for a portrait the reader cannot edit. */
  revision: number;
};

/** One batched read answers for every avatar in the app. */
export type PortraitDirectory = {
  scope: { organizationId: string; userId: string };
  /** False until the portrait table exists on this deployment. */
  available: boolean;
  /** The signed-in account's own portrait in this workspace. */
  self: PortraitConfig | null;
  /** Whose portrait `self` is, and the only one a non-administrator can save. */
  selfSubject: PortraitSubject | null;
  /** The account's own saved choice. "photo" only while it has a photo. */
  selfPicture: PictureChoice;
  people: Record<string, PortraitRecord>;
  members: Record<string, PortraitRecord>;
  /** Explicit choices over the default, by employee or membership id.
   * Administrators read everyone's; anyone else reads only their own. */
  choices: Record<string, PictureOverride>;
  /** People whose uploaded photo is what Work OS shows, with its version: they
   * chose it, or they have no portrait. */
  photos: Record<string, string>;
};

/** Small photo thumbnails by employee or membership, read in one batch. */
export type PersonPhotos = Record<string, string>;

export type PortraitSaveRequest = {
  subject: PortraitSubject;
  expectedRevision: number;
  /** Null returns the person to their photo or initials. */
  config: PortraitConfig | null;
};

export type PortraitSaveResponse = {
  subject: PortraitSubject;
  portrait: PortraitRecord;
  /** True when the account changed its own portrait, which also shows it. */
  own: boolean;
};

export const portraitSubjectKey = (subject: PortraitSubject) =>
  "personId" in subject ? `person:${subject.personId}` : `member:${subject.membershipId}`;

const isOverride = (value: unknown): value is PictureOverride => isPictureChoice(value) && value !== "portrait";

function normalizeSubject(value: unknown): PortraitSubject | null {
  if (!isRecord(value)) return null;
  if (typeof value.personId === "string") return { personId: value.personId };
  return typeof value.membershipId === "string" ? { membershipId: value.membershipId } : null;
}

function normalizeRecords(value: unknown): Record<string, PortraitRecord> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, entry]) => isRecord(entry)
    ? [[id, {
        config: normalizePortraitConfig(entry.config),
        revision: Number.isInteger(entry.revision) && Number(entry.revision) >= 0 ? Number(entry.revision) : 0,
      }]]
    : []));
}

/** Null when the response answers for a different account or workspace, so a
 * late reply can never paint one organization's portraits into another. */
export function normalizePortraitDirectory(
  value: unknown,
  scope: { organizationId: string; userId: string },
): PortraitDirectory | null {
  if (!isRecord(value) || !isRecord(value.scope)) return null;
  if (value.scope.organizationId !== scope.organizationId || value.scope.userId !== scope.userId) return null;
  return {
    scope: { organizationId: scope.organizationId, userId: scope.userId },
    available: value.available !== false,
    self: normalizePortraitConfig(value.self),
    people: normalizeRecords(value.people),
    members: normalizeRecords(value.members),
    selfSubject: normalizeSubject(value.selfSubject),
    selfPicture: isPictureChoice(value.selfPicture) ? value.selfPicture : "portrait",
    choices: isRecord(value.choices)
      ? Object.fromEntries(Object.entries(value.choices).filter((entry): entry is [string, PictureOverride] => isOverride(entry[1])))
      : {},
    photos: isRecord(value.photos)
      ? Object.fromEntries(Object.entries(value.photos).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
      : {},
  };
}

/** Thumbnails are inline WebP from our own encoder and nothing else. */
export function normalizePersonPhotos(value: unknown): PersonPhotos {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] =>
    typeof entry[1] === "string" && /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(entry[1])));
}

/** How long to wait before reading photos again, or false once every one is
 * here. A photo the server could not load is only absent from a successful
 * read, so nothing else would ask for it again. The waits grow to half an hour,
 * because a file can also be gone for good. */
export function photoRetryDelay(expected: Record<string, string>, photos: PersonPhotos | undefined, reads: number): number | false {
  if (Object.keys(expected).every((id) => photos?.[id])) return false;
  return Math.min(15_000 * 2 ** reads, 30 * 60_000);
}

/** The directory after one confirmed save, so every avatar updates at once. */
export function withSavedPortrait(directory: PortraitDirectory, saved: PortraitSaveResponse): PortraitDirectory {
  const next = saved.own ? { ...directory, self: saved.portrait.config } : { ...directory };
  // Someone who saves their own portrait wants it seen.
  if (saved.own && saved.portrait.config) Object.assign(next, withOwnPicture({ ...next, selfSubject: saved.subject }, "portrait"));
  if ("personId" in saved.subject) next.people = { ...directory.people, [saved.subject.personId]: saved.portrait };
  else next.members = { ...directory.members, [saved.subject.membershipId]: saved.portrait };
  return next;
}

/** The directory after the signed-in account changed what it shows. */
export function withOwnPicture(directory: PortraitDirectory, picture: PictureChoice): PortraitDirectory {
  const { selfSubject } = directory;
  if (!selfSubject) return { ...directory, selfPicture: picture };
  const id = "personId" in selfSubject ? selfSubject.personId : selfSubject.membershipId;
  const { [id]: _previous, ...others } = directory.choices;
  return { ...directory, selfPicture: picture, choices: picture === "portrait" ? others : { ...others, [id]: picture } };
}

/** One entry of the save contract's responses, or null when it is unusable. */
export function normalizePortraitRecord(value: unknown): PortraitRecord | null {
  return normalizeRecords({ value }).value ?? null;
}
