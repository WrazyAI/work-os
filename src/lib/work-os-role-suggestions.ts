/** Suggested specialties and daily details for a role someone describes
 * themself during setup. Only that description and the specialties they picked
 * are sent: no name, email, team or company. Nothing is stored. The person
 * checks every suggestion, and setup carries on without them. */

import { readDetails, readRequest, readSpecialties, promptFor, SYSTEM, type Details, type SuggestRequest } from "@wrazy/work-os-shared/role-suggestions";
import { AI_TIMEOUTS, AI_TOKEN_BUDGETS, aiRequestBody, recordAiUsage, resolveAiModels } from "@/lib/work-os-ai-model";

const OPENROUTER_URL = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1/chat/completions";

export { readRequest as readRoleSuggestionRequest };
export type RoleSuggestions = { specialties: string[] } | Details;

/** Typing and picking ask again after a pause, so a careful person asks a few
 * dozen times. The deployment is one instance, so memory is enough. */
export const ROLE_SUGGESTION_WINDOW_MS = 10 * 60_000;
export const ROLE_SUGGESTION_LIMIT = 40;
const windows = new Map<string, { start: number; count: number }>();

/** Seconds to wait, or null when this request may go ahead. */
export function roleSuggestionWait(personId: string, now = Date.now()): number | null {
  for (const [id, each] of windows) if (now - each.start >= ROLE_SUGGESTION_WINDOW_MS) windows.delete(id);
  const mine = windows.get(personId) ?? { start: now, count: 0 };
  if (mine.count >= ROLE_SUGGESTION_LIMIT) return Math.max(1, Math.ceil((mine.start + ROLE_SUGGESTION_WINDOW_MS - now) / 1000));
  windows.set(personId, { ...mine, count: mine.count + 1 });
  return null;
}

/** Throws when nobody could answer; the companion then uses the person's own words. */
export async function suggestForRole(ask: SuggestRequest, signal?: AbortSignal): Promise<RoleSuggestions> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("Role suggestions are not configured.");
  const model = resolveAiModels().nextSteps, timeout = AbortSignal.timeout(AI_TIMEOUTS.roleSuggestions);
  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(aiRequestBody(model, {
      temperature: 0.3,
      max_tokens: AI_TOKEN_BUDGETS.roleSuggestions,
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: promptFor(ask) }],
      response_format: { type: "json_object" },
    })),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(`Role suggestions: the provider answered ${response.status}.`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  recordAiUsage("onboarding_suggestions", model, payload);
  const answer: unknown = JSON.parse(payload.choices?.[0]?.message?.content ?? "");
  return ask.want === "specialties" ? { specialties: readSpecialties(answer, ask.role) } : readDetails(answer);
}
