import { execFileSync } from "node:child_process";
import type { IncomingMessage } from "node:http";
import { dirname, resolve } from "node:path";
import { loadEnv, type Plugin } from "vite";
import { aiRequestBody, recordAiUsage, resolveAiModels } from "../../../src/lib/work-os-ai-model";
// By path: the preview server reads this before any alias exists.
import { SYSTEM, promptFor, readDetails, readRequest, readSpecialties, type SuggestRequest } from "../../../packages/work-os-shared/src/role-suggestions";

/**
 * Live suggestions for the studio, answered by the preview server so the key
 * never reaches the page. It uses the app's own model map and routing. The
 * preview server listens on this computer only; the app asks the authenticated
 * route instead (src/app/api/work-os/me/onboarding/suggest).
 */
const ENDPOINT = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1/chat/completions";
const KEY = "OPENROUTER_API_KEY";
const MAX_BODY = 4_000;

/** This checkout's environment, or the main checkout's when this is a worktree. */
function findKey(repo: string) {
  const places = [repo];
  try { places.push(dirname(resolve(repo, execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd: repo, encoding: "utf8" }).trim()))); } catch { /* not a git checkout */ }
  return process.env[KEY] || places.map((place) => loadEnv("development", place, KEY)[KEY]).find(Boolean);
}

async function ask(request: SuggestRequest, key: string, signal: AbortSignal) {
  const model = resolveAiModels().nextSteps;
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(aiRequestBody(model, {
      temperature: 0.3,
      max_tokens: 1_500,
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: promptFor(request) }],
      response_format: { type: "json_object" },
    })),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
  if (!response.ok) throw new Error(`provider answered ${response.status}`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  recordAiUsage("onboarding_suggestions", model, payload);
  const answer: unknown = JSON.parse(payload.choices?.[0]?.message?.content ?? "");
  return request.want === "specialties" ? { specialties: readSpecialties(answer, request.role) } : readDetails(answer);
}

async function read(req: IncomingMessage) {
  let text = "";
  for await (const chunk of req) { text += chunk; if (text.length > MAX_BODY) return null; }
  try { return readRequest(JSON.parse(text)); } catch { return null; }
}

export function roleSuggestions(repo: string): Plugin {
  return {
    name: "onboarding-studio-suggestions",
    apply: "serve",
    configureServer(server) {
      const key = findKey(repo);
      if (!key) server.config.logger.warn(`Onboarding studio: no ${KEY}, so role suggestions will say they are unavailable.`);
      server.middlewares.use("/__studio/suggest", async (req, res) => {
        const send = (status: number, body: unknown) => { if (res.writableEnded || res.destroyed) return; res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
        // Requests cost money, so only this preview's own pages may make them.
        const host = req.headers.host ?? "";
        if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host) || req.headers.origin !== `http://${host}`) return send(403, { error: "forbidden" });
        if (req.method !== "POST" || !req.headers["content-type"]?.startsWith("application/json")) return send(405, { error: "unsupported" });
        const request = await read(req);
        if (!request) return send(400, { error: "invalid" });
        if (!key) return send(503, { error: "unavailable" });
        const gone = new AbortController();
        res.on("close", () => gone.abort());
        try { send(200, await ask(request, key, gone.signal)); }
        catch (error) { if (!gone.signal.aborted) { server.config.logger.warn(`Onboarding studio suggestions: ${(error as Error).message}`); send(502, { error: "unavailable" }); } }
      });
    },
  };
}
