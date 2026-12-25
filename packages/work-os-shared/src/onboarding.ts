export const WORK_PROFILE_CATALOG_VERSION = "2026-10-05.2";

export type ProfileItemKind = "responsibility" | "deliverable" | "evidence";
export type ProfileItemSource = "imported" | "suggested" | "user";

export interface WorkProfileItem {
  id: string;
  kind: ProfileItemKind;
  label: string;
  source: ProfileItemSource;
}

export interface WorkArchetype {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  specialties: Array<{ id: string; name: string }>;
  items: WorkProfileItem[];
}

const item = (archetype: string, kind: ProfileItemKind, label: string): WorkProfileItem => ({
  id: `${archetype}:${kind}:${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
  kind,
  label,
  source: "suggested",
});

function archetype(
  id: string,
  name: string,
  description: string,
  keywords: string[],
  specialties: string[],
  responsibilities: string[],
  deliverables: string[],
  evidence: string[],
): WorkArchetype {
  return {
    id, name, description, keywords,
    specialties: specialties.map((name) => ({ id: `${id}:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name })),
    items: [
      ...responsibilities.map((label) => item(id, "responsibility", label)),
      ...deliverables.map((label) => item(id, "deliverable", label)),
      ...evidence.map((label) => item(id, "evidence", label)),
    ],
  };
}

export const WORK_ARCHETYPES: WorkArchetype[] = [
  archetype("engineering", "Engineering", "Build and operate reliable software systems.", ["engineer", "developer", "software", "devops", "qa", "data"], ["Frontend", "Backend", "Mobile", "Platform", "Data", "Quality"], ["Design and implement software", "Review and improve code", "Diagnose defects and incidents", "Maintain technical quality"], ["Code changes", "Pull requests", "Tests", "Deployments", "Technical documents"], ["GitHub", "Build and deployment systems"]),
  archetype("people-finance", "People & Finance", "Support healthy teams and responsible business operations.", ["people", "human resources", "hr", "finance", "accounting", "recruiter"], ["People operations", "Recruiting", "Learning", "Accounting", "Planning", "Compliance"], ["Support employee or financial operations", "Maintain accurate records", "Coordinate review cycles", "Improve policy and process clarity"], ["Completed cases", "Reports", "Reconciliations", "Hiring or people plans", "Policy documents"], ["HR or finance systems", "Approved documents"]),
  archetype("design", "Design", "Shape useful, coherent experiences and product systems.", ["design", "designer", "ux", "ui", "researcher"], ["Product design", "Research", "Content design", "Design systems", "Brand"], ["Explore user problems", "Design product experiences", "Maintain design consistency", "Validate solutions"], ["Flows and prototypes", "Research findings", "Design specifications", "Content systems"], ["Figma", "Research repositories"]),
  archetype("marketing", "Marketing & Growth", "Create demand, communicate value, and improve acquisition.", ["marketing", "growth", "seo", "content", "brand"], ["Content", "Lifecycle", "Performance", "SEO", "Brand", "Community"], ["Plan campaigns", "Create and distribute content", "Measure channel performance", "Improve audience conversion"], ["Campaigns", "Content assets", "Channel reports", "Experiments", "Positioning"], ["Analytics platforms", "Publishing platforms"]),
  archetype("sales", "Sales", "Create qualified opportunities and move buyers toward a decision.", ["sales", "account executive", "business development", "bdr", "sdr"], ["Prospecting", "Account management", "Solutions", "Partnerships", "Revenue operations"], ["Develop qualified pipeline", "Understand buyer needs", "Progress opportunities", "Maintain account context"], ["Qualified opportunities", "Discovery notes", "Proposals", "Forecast updates"], ["CRM", "Call and meeting systems"]),
  archetype("support", "Customer Support & Success", "Resolve customer needs and help accounts realize value.", ["support", "customer success", "helpdesk"], ["Technical support", "Customer success", "Onboarding", "Escalations", "Education"], ["Resolve customer requests", "Guide customer adoption", "Document recurring issues", "Coordinate escalations"], ["Resolved conversations", "Account updates", "Help content", "Escalation summaries"], ["Support platform", "CRM and call systems"]),
  archetype("operations", "Operations", "Make recurring business processes dependable and visible.", ["operations", "operator", "project manager", "coordinator", "logistics"], ["Business operations", "Project delivery", "Vendor operations", "Quality", "Logistics"], ["Run operational workflows", "Coordinate dependencies", "Improve process reliability", "Resolve operational blockers"], ["Completed workflows", "Operating reports", "Process documentation", "Delivery plans"], ["Operational systems", "Shared documents"]),
  archetype("customer-service", "Customer Service", "Answer customer questions and resolve issues across channels.", ["customer service", "service agent", "call center", "contact center", "customer care"], ["Customer inquiries", "Complaints", "Order support", "Billing questions", "Knowledge base"], ["Respond to customer questions", "Resolve issues and complaints", "Keep customer records accurate", "Explain products and policies"], ["Resolved tickets and conversations", "Customer follow-ups", "Order or refund adjustments", "Help and policy content"], ["Support or call systems", "CRM"]),
];

export const CUSTOM_ARCHETYPE: WorkArchetype = {
  id: "custom", name: "Something else", description: "Describe a role that does not fit the standard scopes.", keywords: [], specialties: [], items: [],
};

/** "Something else" has no reviewed specialties, so the person's own are kept by
 *  name: `custom:Stage management`. */
export const CUSTOM_SPECIALTY_PREFIX = "custom:";
export const customSpecialtyName = (id: string) => (/^custom:(?=.*[\p{L}\p{N}])[^\p{Cc}]{1,40}$/u.test(id) ? id.slice(CUSTOM_SPECIALTY_PREFIX.length) : null);

export function workProfileCatalog() {
  return {
    version: WORK_PROFILE_CATALOG_VERSION, archetypes: [...WORK_ARCHETYPES, CUSTOM_ARCHETYPE],
    /** This server keeps a described role's own specialties, and can suggest some.
     *  A companion only sends them where it says so. */
    customSpecialties: true,
  };
}

export function inferArchetype(title: string | null | undefined): string | null {
  const normalized = String(title ?? "").trim().toLowerCase();
  if (!normalized) return null;
  let best: { id: string; score: number } | null = null;
  for (const candidate of WORK_ARCHETYPES) {
    const score = candidate.keywords.reduce((total, keyword) => total + (normalized.includes(keyword) ? keyword.length : 0), 0);
    if (score && (!best || score > best.score)) best = { id: candidate.id, score };
  }
  return best?.id ?? null;
}

/** A reviewed role carries specialties, and picking the role without one
 *  leaves the next step with nothing to suggest. "Something else" has no
 *  reviewed specialties, so it is exempt: its own title is the signal. */
export function specialtySelectionIssue(archetype: WorkArchetype, specialtyIds: unknown) {
  if (!archetype.specialties.length) return null;
  const requested = Array.isArray(specialtyIds) ? [...new Set(specialtyIds.map(String))] : [];
  const valid = new Set(archetype.specialties.map((specialty) => specialty.id));
  return requested.some((id) => valid.has(id)) ? null : "Choose at least one specialty for the selected role.";
}

export function validateArchetypeSelection(
  archetypeId: unknown,
  specialtyIds: unknown,
  options: { requireSpecialty?: boolean } = {},
) {
  const archetype = [...WORK_ARCHETYPES, CUSTOM_ARCHETYPE].find((candidate) => candidate.id === archetypeId);
  if (!archetype) throw new Error("Select a valid work archetype.");
  const requested = Array.isArray(specialtyIds) ? [...new Set(specialtyIds.map(String))] : [];
  const valid = new Set(archetype.specialties.map((specialty) => specialty.id));
  const known = (id: string) => valid.has(id) || (archetype.id === CUSTOM_ARCHETYPE.id && customSpecialtyName(id) !== null);
  if (requested.some((id) => !known(id))) throw new Error("One or more specialties do not belong to the selected archetype.");
  // Draft saves opt out: clearing a role deliberately clears its specialties,
  // and an unfinished draft may sit in that state until the employee picks one.
  if (options.requireSpecialty) {
    const issue = specialtySelectionIssue(archetype, requested);
    if (issue) throw new Error(issue);
  }
  return { archetype, specialtyIds: requested.slice(0, 12) };
}

export function normalizeProfileItems(input: unknown, fallback: Partial<Record<ProfileItemKind, unknown>> = {}): WorkProfileItem[] {
  const kinds: ProfileItemKind[] = ["responsibility", "deliverable", "evidence"];
  if (Array.isArray(input)) {
    const seen = new Set<string>();
    return input.flatMap((raw, index) => {
      if (!raw || typeof raw !== "object") return [];
      const row = raw as Record<string, unknown>;
      const kind = kinds.includes(row.kind as ProfileItemKind) ? row.kind as ProfileItemKind : null;
      const label = typeof row.label === "string" ? row.label.trim().slice(0, 120) : "";
      const source = ["imported", "suggested", "user"].includes(String(row.source)) ? row.source as ProfileItemSource : "user";
      const dedupe = `${kind}:${label.toLowerCase()}`;
      if (!kind || !label || seen.has(dedupe)) return [];
      seen.add(dedupe);
      return [{ id: typeof row.id === "string" && row.id.trim() ? row.id.slice(0, 180) : `user:${kind}:${index}`, kind, label, source }];
    }).slice(0, 90);
  }
  return kinds.flatMap((kind) => Array.isArray(fallback[kind])
    ? (fallback[kind] as unknown[]).map((label, index) => ({ id: `legacy:${kind}:${index}`, kind, label: String(label).trim().slice(0, 120), source: "user" as const })).filter((entry) => entry.label)
    : []);
}
