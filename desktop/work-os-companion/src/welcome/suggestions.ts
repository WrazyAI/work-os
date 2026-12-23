/**
 * How suggestions for a role described by hand meet the answers already given.
 * What is asked and accepted is shared with the server.
 */
import { CUSTOM_SPECIALTY_PREFIX as PREFIX, customSpecialtyName, type WorkProfileItem } from "@wrazy/work-os-shared/onboarding";
import { LIMITS, ROLE_DETAIL_KINDS as KINDS, roleTextSlug as slug, sameRoleText as same, tidyRoleText as tidy, type Details } from "@wrazy/work-os-shared/role-suggestions";
import type { Form } from "./setup";
export { LIMITS, SYSTEM, promptFor, readDetails, readRequest, readSpecialties, type Details, type SuggestRequest } from "@wrazy/work-os-shared/role-suggestions";

export interface Offered { id: string; name: string; source: "suggested" | "user" }

/* How it meets the answers ------------------------------------------------- */

export const roleOf = (form: Form) => (form.archetypeId === "custom" ? tidy(form.customRole, LIMITS.role) : "");
export const picksOf = (form: Form) => form.offered.filter((entry) => form.specialtyIds.includes(entry.id)).map((entry) => entry.name);
/** What the daily details depend on. A different key means they are out of date. */
export const detailsKey = (form: Form) => { const role = roleOf(form); return role.length < LIMITS.least ? "" : JSON.stringify([role.toLowerCase(), ...picksOf(form).map((name) => name.toLowerCase()).sort()]); };
export const drafting = (form: Form) => detailsKey(form) !== "" && form.draftedFor !== detailsKey(form);
/** A suggestion nobody has touched. Anything added or put back is the person's. */
export const untouched = (item: WorkProfileItem) => item.source === "suggested" && item.id.startsWith(PREFIX);

/** A saved role comes back with its picks and its list, so neither is asked for again. */
export function recalled(form: Form): Form {
  if (form.archetypeId !== "custom") return form;
  const offered = form.specialtyIds.flatMap((id): Offered[] => { const name = customSpecialtyName(id); return name ? [{ id, name, source: "user" }] : []; });
  const next = { ...form, offered, offeredFor: offered.length ? roleOf(form) : "" };
  return { ...next, draftedFor: form.items.length ? detailsKey(next) : "" };
}

/** New names replace old ones, except those already picked or typed. */
export function offer(form: Form, role: string, names: string[]): Form {
  if (!same(roleOf(form), role)) return form;
  const kept = form.offered.filter((entry) => entry.source === "user" || form.specialtyIds.includes(entry.id));
  const fresh = names.filter((name) => !kept.some((entry) => same(entry.name, name))).map((name): Offered => ({ id: PREFIX + name, name, source: "suggested" }));
  return { ...form, offeredFor: role, offered: [...kept, ...fresh] };
}

export function addSpecialty(form: Form, text: string): Form {
  const name = tidy(text, LIMITS.specialty);
  if (!slug(name)) return form;
  const found = form.offered.find((entry) => same(slug(entry.name), slug(name)));
  const id = found?.id ?? PREFIX + name;
  return {
    ...form,
    offered: found ? form.offered : [...form.offered, { id, name, source: "user" }],
    specialtyIds: form.specialtyIds.includes(id) ? form.specialtyIds : [...form.specialtyIds, id],
  };
}

/** Fresh details replace untouched ones. What the person added stays, and what
 *  they removed stays removed. */
export function draft(form: Form, key: string, details: Details): Form {
  if (detailsKey(form) !== key) return form;
  const kept = form.items.filter((item) => !untouched(item));
  const known = [...kept, ...form.removed];
  const fresh = KINDS.flatMap((kind) => details[kind]
    .filter((label) => !known.some((item) => item.kind === kind && same(item.label, label)))
    .map((label): WorkProfileItem => ({ id: `${PREFIX}${kind}:${slug(label)}`, kind, label, source: "suggested" })));
  return { ...form, draftedFor: key, items: [...kept, ...fresh] };
}

/** With no suggestions to go on, the person's own words are the starting list,
 *  so nobody is stopped because a service was unavailable. */
export function draftFromAnswers(form: Form): Form {
  const key = detailsKey(form), names = picksOf(form);
  if (!key) return form;
  // A list already suggested for this role is closer than starting again.
  if (form.items.some((item) => untouched(item) && item.kind !== "responsibility") && form.draftedFor && JSON.parse(form.draftedFor)[0] === JSON.parse(key)[0]) return { ...form, draftedFor: key };
  return draft(form, key, { responsibility: (names.length ? names : [roleOf(form)]).slice(0, LIMITS.picks), deliverable: [], evidence: [] });
}
