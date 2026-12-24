import "./requestAbortCompatibility";
import { secureState } from "./vault";
import { diagnostics } from "./diagnostics";
import { machineCadenceHeaders } from "./localSettings";
import { isSessionExpired } from "./sessionState";
import { emit } from "./tauriEvents";
import type { OfflineAction } from "./types";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";

const MAX_QUEUE_ATTEMPTS = 6;

/** A 401 means the workspace no longer accepts this device's session (revoked,
 * or expired while the two clocks disagreed). Signing it out here is what turns
 * a wall of failed requests into the connect screen with a reason. */
async function dropRejectedSession(path: string) {
  diagnostics.warn("auth.session.rejected", `The workspace rejected this device's session (${path})`, { path });
  await secureState.clearSession().catch(() => undefined);
  void emit("work-os://desktop-session-rejected", { reason: "invalid" });
}

// Offline sync bypass (debugger scenario): when active, no network call may
// leave the app. Reads are served by scenario fixtures at the view layer;
// writes are simulated by App-level handlers.
let syncBypassActive = false;
// Dev-only bridge: scenario mode can register its fabricated session so the
// API layer resolves it in a plain browser. Never active in production builds.
let debugSession: import("./types").DesktopSession | null = null;
export function setDebugSession(session: import("./types").DesktopSession | null) {
  debugSession = import.meta.env && import.meta.env.DEV ? session : null;
}
export function setSyncBypass(active: boolean) {
  syncBypassActive = active;
}
export class SyncBypassError extends Error {
  constructor() {
    super("Offline sync bypass is active — the backend was not contacted.");
    this.name = "SyncBypassError";
  }
}
const MAX_BACKOFF_MS = 60 * 60_000;
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export type QueueFlushResult = {
  sent?: number;
  remaining: number;
  needsAttention: number;
  retiredAttendanceControls?: number;
};

function cleanBase(value: string) { return value.trim().replace(/\/$/, ""); }

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryable: boolean,
    readonly conflict = false,
    readonly reason?: string,
    /** Parsed error body, kept so a route can return a truthful partial
     * receipt (for example evidence that was saved before completion failed). */
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export function classifyRequestFailure(error: unknown) {
  if (error instanceof ApiRequestError) {
    return {
      retryable: error.retryable,
      conflict: error.conflict,
      status: error.status,
      message: error.message,
    };
  }
  const network = error instanceof TypeError
    || (error instanceof DOMException && ["AbortError", "TimeoutError"].includes(error.name));
  return {
    retryable: network,
    conflict: false,
    status: null,
    message: error instanceof Error ? error.message : "Request failed",
  };
}

/** What a conversation says when a message could not be sent. A request that
 * never got an answer carries only the browser's wording ("Failed to fetch"),
 * which names nothing a person can act on. */
export function chatFailureText(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError && error.status === null && error.retryable) {
    return "Your message didn't reach Wrazy HQ. Check your connection, then try again.";
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function backoffMs(attempts: number) {
  const base = Math.min(MAX_BACKOFF_MS, 5_000 * 2 ** Math.max(0, attempts - 1));
  return base + Math.floor(Math.random() * Math.min(5_000, base / 4));
}

function reschedule(action: OfflineAction, error: unknown, now = Date.now()): OfflineAction {
  const failure = classifyRequestFailure(error);
  const attempts = action.attempts + 1;
  const terminal = !failure.retryable || attempts >= MAX_QUEUE_ATTEMPTS;
  return {
    ...action,
    attempts,
    lastError: failure.message,
    statusCode: failure.status ?? undefined,
    status: terminal ? "needs_attention" : "pending",
    failureKind: terminal
      ? failure.conflict ? "conflict" : failure.retryable ? "retry_exhausted" : "permanent"
      : undefined,
    nextAttemptAt: terminal ? undefined : new Date(now + backoffMs(attempts)).toISOString(),
  };
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, scope?: { organizationId: string }): Promise<T> {
  return diagnostics.withSpan("api.request", async () => {
    if (syncBypassActive) throw new SyncBypassError();
    const session = (await secureState.session()) ?? (import.meta.env && import.meta.env.DEV ? debugSession : null);
    if (!session || isSessionExpired(session)) {
      throw new ApiRequestError("Connect this device to Wrazy HQ.", 401, false);
    }
    if (scope && scope.organizationId !== session.organizationId) {
      throw new ApiRequestError("The workspace changed. Reopen this page in the current workspace.", 409, false);
    }
    const signal = init.signal ?? AbortSignal.timeout(20_000);
    const url = `${cleanBase(session.apiBase)}${path}`;
    const transportFailure = (error: unknown): unknown => {
      if (init.signal?.aborted && error instanceof Error && error.name === "AbortError") return error;
      const failure = classifyRequestFailure(error);
      /* A request that never produced an answer is worth naming exactly: the
         host proves where it was addressed, and the error name separates a
         timeout from a connection-level failure. */
      let host = "";
      try { host = new URL(url).host; } catch { /* a relative dev-proxy URL has no host */ }
      diagnostics.warn("api.request.transport_failed", failure.message, {
        path,
        method: init.method ?? "GET",
        host,
        errorName: error instanceof Error ? error.name : typeof error,
      });
      return new ApiRequestError(failure.message, null, true);
    };
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        signal,
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "X-Work-OS-Organization-Id": session.organizationId,
          // This machine's own config file, when it names a cadence.
          ...machineCadenceHeaders(),
          ...(init.body && !(typeof FormData !== "undefined" && init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
          ...init.headers,
        },
      });
    } catch (error) {
      throw transportFailure(error);
    }
    const isRead = (init.method ?? "GET").toUpperCase() === "GET";
    const result = response.status === 204 ? undefined : await response.json().catch((error: unknown) => {
      /* A read whose body was cut off has no answer; `{}` would show the record
         as empty. An accepted write keeps `{}`: failing it would queue it again. */
      if (response.ok && isRead && !(error instanceof SyntaxError)) throw transportFailure(error);
      return {};
    });
    if (!response.ok) {
      if (response.status === 401) await dropRejectedSession(path);
      const message = (result as { error?: string } | undefined)?.error || `Work OS request failed (${response.status})`;
      const reason = typeof (result as { reason?: unknown } | undefined)?.reason === "string"
        ? (result as { reason: string }).reason
        : undefined;
      throw new ApiRequestError(message, response.status, RETRYABLE_STATUS.has(response.status), response.status === 409, reason, result);
    }
    return result as T;
  }, { path, method: init.method ?? "GET", statusHint: "request" }, "sync");
}

/** A spoken recap clip: the WAV, the words it says, and the revision those
 * words belong to. `stale` means the recap has moved on since the card was
 * rendered, so the caller refreshes the card before playing. */
export type RecapSpeechClip = {
  bytes: ArrayBuffer;
  mimeType: string;
  lines: Array<{ text: string; time: string | null; ref?: string | null }>;
  revision: number | null;
  stale: boolean;
};

/** Streams one recap read aloud. The route takes the recap's id (never text) and
 * answers with the audio plus the lines it spoke, so the prompter shows exactly
 * what is being said. */
export async function apiRequestAudio(
  path: string,
  body: { intervalId: string; revision: number | null; voice: string },
): Promise<RecapSpeechClip> {
  return diagnostics.withSpan("api.requestAudio", async () => {
    if (syncBypassActive) throw new SyncBypassError();
    const session = (await secureState.session()) ?? (import.meta.env && import.meta.env.DEV ? debugSession : null);
    if (!session || isSessionExpired(session)) {
      throw new ApiRequestError("Connect this device to Wrazy HQ.", 401, false);
    }
    let response: Response;
    try {
      response = await fetch(`${cleanBase(session.apiBase)}${path}`, {
        method: "POST",
        // Longer than the server's own provider budget: the clip is worth
        // waiting for, and it is cached for every replay after the first.
        signal: AbortSignal.timeout(90_000),
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "X-Work-OS-Organization-Id": session.organizationId,
          "Content-Type": "application/json",
          ...machineCadenceHeaders(),
        },
        body: JSON.stringify(body),
      });
    } catch (error) {
      const failure = classifyRequestFailure(error);
      throw new ApiRequestError(failure.message, null, true);
    }
    if (!response.ok) {
      if (response.status === 401) await dropRejectedSession(path);
      const detail = await response.json().catch(() => null) as { error?: unknown } | null;
      const message = typeof detail?.error === "string" && detail.error
        ? detail.error
        : "Reading that recap is unavailable right now. Try again in a moment.";
      throw new ApiRequestError(message, response.status, RETRYABLE_STATUS.has(response.status));
    }
    // One parser, two spoken surfaces: a recap read and a next-steps read both
    // answer with the words they spoke, so the visible line and the voice can
    // never diverge.
    const linesHeader = response.headers.get("x-work-os-recap-lines")
      ?? response.headers.get("x-work-os-next-steps-lines");
    let lines: RecapSpeechClip["lines"] = [];
    if (linesHeader) {
      try {
        const parsed = JSON.parse(decodeURIComponent(linesHeader));
        if (Array.isArray(parsed)) {
          lines = parsed.flatMap((entry) => entry && typeof entry === "object" && typeof (entry as { text?: unknown }).text === "string"
            ? [{
                text: (entry as { text: string }).text,
                time: typeof (entry as { time?: unknown }).time === "string" ? (entry as { time: string }).time : null,
                ref: typeof (entry as { ref?: unknown }).ref === "string" ? (entry as { ref: string }).ref : null,
              }]
            : []);
        }
      } catch { lines = []; }
    }
    const revisionHeader = response.headers.get("x-work-os-recap-revision");
    const revision = revisionHeader && Number.isFinite(Number(revisionHeader)) ? Number(revisionHeader) : null;
    return {
      bytes: await response.arrayBuffer(),
      mimeType: response.headers.get("content-type") ?? "audio/wav",
      lines,
      revision,
      stale: response.headers.get("x-work-os-recap-stale") === "1",
    };
  }, { path, method: "POST", statusHint: "audio" }, "sync");
}

/**
 * Authenticated response for callers that must read headers or bytes (admin
 * reviewed speech) instead of the JSON envelope `apiRequest` returns. It keeps
 * the same session, bearer, organization and machine-cadence contract, and a
 * 401 still drops the rejected device session.
 */
/** One deadline for a non-JSON admin request. External cancellation and the
 * provider budget both abort the same fetch, and the timer is cleared on every
 * exit so a long-lived window does not accumulate timers. */
function rawDeadlineSignal(external: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("The request timed out.", "TimeoutError"));
  }, Math.max(1, timeoutMs));
  const onAbort = () => {
    clearTimeout(timer);
    controller.abort(external?.reason);
  };
  if (external?.aborted) onAbort();
  else external?.addEventListener("abort", onAbort, { once: true });
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      external?.removeEventListener("abort", onAbort);
    },
  };
}

export async function apiRequestRaw(
  path: string,
  init: RequestInit = {},
  options: { timeoutMs?: number; organizationId?: string } = {},
): Promise<Response> {
  if (syncBypassActive) throw new SyncBypassError();
  const session = (await secureState.session()) ?? (import.meta.env && import.meta.env.DEV ? debugSession : null);
  if (!session || isSessionExpired(session)) {
    throw new ApiRequestError("Connect this device to Wrazy HQ.", 401, false);
  }
  if (options.organizationId && options.organizationId !== session.organizationId) {
    throw new ApiRequestError("The workspace changed. Reopen this page in the current workspace.", 409, false);
  }
  const deadline = rawDeadlineSignal(init.signal ?? undefined, options.timeoutMs ?? 20_000);
  let response: Response;
  try {
    response = await fetch(`${cleanBase(session.apiBase)}${path}`, {
      ...init,
      signal: deadline.signal,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${session.token}`,
        "X-Work-OS-Organization-Id": session.organizationId,
        ...machineCadenceHeaders(),
        ...(init.body && !(typeof FormData !== "undefined" && init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch (error) {
    if (deadline.signal.aborted && error instanceof Error && error.name === "AbortError") throw error;
    const failure = classifyRequestFailure(error);
    throw new ApiRequestError(failure.message, null, true);
  } finally {
    deadline.dispose();
  }
  if (response.status === 401) await dropRejectedSession(path);
  return response;
}

/** Authenticated binary fetch for protected media such as screenshot previews. */
export async function apiRequestBlob(path: string, label = "Media"): Promise<Blob> {
  return diagnostics.withSpan("api.requestBlob", async () => {
    if (syncBypassActive) throw new SyncBypassError();
    const session = (await secureState.session()) ?? (import.meta.env && import.meta.env.DEV ? debugSession : null);
    if (!session || isSessionExpired(session)) {
      throw new ApiRequestError("Connect this device to Wrazy HQ.", 401, false);
    }
    let response: Response;
    try {
      response = await fetch(`${cleanBase(session.apiBase)}${path}`, {
        signal: AbortSignal.timeout(30_000),
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "X-Work-OS-Organization-Id": session.organizationId,
        },
      });
    } catch (error) {
      const failure = classifyRequestFailure(error);
      throw new ApiRequestError(failure.message, null, true);
    }
    if (!response.ok) {
      if (response.status === 401) await dropRejectedSession(path);
      throw new ApiRequestError(`${label} failed (${response.status})`, response.status, RETRYABLE_STATUS.has(response.status));
    }
    return response.blob();
  }, { path, method: "GET", statusHint: "blob" }, "sync");
}

type TaskCompletionResponse = {
  task: { completed?: boolean; provider?: string };
  providerStatus?: string;
  reconciled?: boolean;
};

/** True when a queue-aware mutation was saved on this device for retry instead
 * of reaching the server. Callers must never report it as delivered. */
export function isQueuedResult(value: unknown): value is { queued: true } {
  return !!value && typeof value === "object" && (value as { queued?: unknown }).queued === true;
}

/**
 * Applies an idempotent task completion state and reconciles an ambiguous
 * response against Nifty-backed task detail before surfacing a failure.
 *
 * A transport can disappear after Nifty has committed the mutation. Retrying
 * the write would be misleading and can duplicate downstream events, while
 * reporting the request as failed contradicts the provider. The detail route
 * refreshes the single task from Nifty, so a matching readback is definitive.
 */
export async function updateTaskCompletion(taskId: string, completed: boolean): Promise<TaskCompletionResponse> {
  const path = `/api/work-os/me/tasks/${encodeURIComponent(taskId)}`;
  try {
    return await apiRequest<TaskCompletionResponse>(path, {
      method: "PATCH",
      body: JSON.stringify({ completed }),
    });
  } catch (mutationError) {
    try {
      const readback = await apiRequest<TaskCompletionResponse>(path);
      if (readback.task?.completed === completed) {
        diagnostics.warn("task.completion_reconciled", "Recovered task completion after an ambiguous mutation response", {
          taskId,
          completed,
        });
        return { ...readback, providerStatus: readback.task?.provider === "local" ? "work_os_confirmed" : "nifty_confirmed", reconciled: true };
      }
    } catch {
      // Preserve the mutation failure; it is the actionable error for the user.
    }
    throw mutationError;
  }
}

export type TaskEvidenceUploadResult =
  | { outcome: "completed"; evidence: TaskEvidenceRecord; task?: Record<string, any>; providerStatus?: string }
  | { outcome: "attached"; evidence: TaskEvidenceRecord }
  | { outcome: "completion_failed"; evidence: TaskEvidenceRecord; error: string };

/**
 * Uploads one employee-attached completion file. The server persists the
 * evidence row before it confirms completion, so a 502 may still carry a
 * truthful saved-evidence receipt; the caller retries only the completion.
 * This mutation is never queued offline: a file upload cannot be replayed
 * safely after its local File object is gone.
 */
export async function uploadTaskCompletionEvidence(
  taskId: string,
  file: File,
  note: string,
  complete: boolean,
  idempotencyKey: string,
): Promise<TaskEvidenceUploadResult> {
  const form = new FormData();
  form.set("file", file);
  form.set("note", note);
  form.set("complete", complete ? "true" : "false");
  form.set("idempotency_key", idempotencyKey);
  try {
    const result = await apiRequest<{ evidence: TaskEvidenceRecord; task?: Record<string, any> | null; providerStatus?: string }>(
      `/api/work-os/me/tasks/${encodeURIComponent(taskId)}/completion-evidence`,
      { method: "POST", body: form, signal: AbortSignal.timeout(60_000) },
    );
    if (complete && result.task?.completed === true) {
      return { outcome: "completed", evidence: result.evidence, task: result.task, providerStatus: result.providerStatus };
    }
    return { outcome: "attached", evidence: result.evidence };
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 502) {
      const payload = error.payload as { evidence?: TaskEvidenceRecord; error?: string } | null;
      if (payload?.evidence) {
        return {
          outcome: "completion_failed",
          evidence: payload.evidence,
          error: payload.error || "The evidence was saved, but the task is not complete yet.",
        };
      }
    }
    throw error;
  }
}

/** Full-state saves: a newer PUT on the same path replaces the whole plan or
 * onboarding payload, so older queued copies are superseded by definition. */
function isFullStateSave(path: string, method: string) {
  if (method === "PUT") return path === "/api/work-os/me/plan" || path === "/api/work-os/me/onboarding";
  // A structured EOD draft save carries the whole composition. Replaying an
  // older queued draft after a newer one would silently revert the employee's
  // latest lines and summary; submission has its own path and is never folded.
  return method === "PATCH" && /^\/api\/work-os\/reports\/[^/]+$/.test(path);
}

export async function sendOrQueue(path: string, method: "POST" | "PUT" | "PATCH", body: Record<string, unknown>) {
  if (syncBypassActive) throw new SyncBypassError();
  const createdAt = new Date().toISOString();
  const replaySafeBody = { ...body, observed_at: body.observed_at ?? createdAt };
  const action: OfflineAction = {
    id: crypto.randomUUID(),
    path,
    method,
    body: replaySafeBody,
    createdAt,
    attempts: 0,
    status: "pending",
  };
  const fullState = isFullStateSave(path, method);
  // Capture only the older copies that exist before this save starts. A newer
  // draft may be queued while this request is in flight and must survive.
  const superseded = fullState
    ? new Set((await secureState.queue())
      .filter((queued) => queued.path === path && queued.method === method)
      .map((queued) => queued.id))
    : null;
  try {
    const result = await apiRequest(path, {
      method,
      headers: { "Idempotency-Key": action.id },
      body: JSON.stringify(replaySafeBody),
    });
    if (superseded) {
      // The server now holds this newer payload, so earlier copies are stale.
      // Leaving one queued keeps reporting "needs attention" for work this
      // save already replaced, and replaying it would revert newer content.
      const queue = await secureState.queue();
      const live = queue.filter((queued) => !superseded.has(queued.id));
      if (live.length !== queue.length) await secureState.saveQueue(live);
    }
    return result;
  } catch (error) {
    const failure = classifyRequestFailure(error);
    if (!failure.retryable) throw error;
    diagnostics.warn("offline_queue.enqueued", "Request queued for retry", { path, method }, { source: "sync" });
    const queue = await secureState.queue();
    const pending = isFullStateSave(path, method)
      ? queue.filter((queued) => queued.path !== path || queued.method !== method || queued.status === "needs_attention")
      : queue;
    await secureState.saveQueue([...pending, action]);
    return { queued: true };
  }
}

export function readyInterpretations(queue: OfflineAction[]): OfflineAction[] {
  return queue.filter((action) => action.path === "/api/work-os/me/interpret" && action.status === "ready_for_review");
}

/** The manual classifier is an explicit choice, so it cancels a stale queued proposal. */
export async function discardReadyInterpretation(id: string) {
  const queue = await secureState.queue();
  await secureState.saveQueue(queue.filter((action) => action.id !== id || action.status !== "ready_for_review"));
}

export async function flushQueue(now = Date.now()): Promise<QueueFlushResult> {
  return diagnostics.withSpan("offline_queue.flush", async () => {
    let queue = await secureState.queue();
    if (syncBypassActive) {
      return { remaining: queue.length, needsAttention: queue.filter((action) => action.status === "needs_attention").length };
    }
    const obsoleteAttendance = queue.filter((action) => {
      if (action.path.replace(/\/$/, "") !== "/api/work-os/me/workday") return false;
      if (action.method === "POST") return true;
      return action.method === "PATCH" && !["late_reason", "resolve_missed_clock_out"].includes(String(action.body.action ?? ""));
    });
    if (obsoleteAttendance.length) {
      const obsoleteIds = new Set(obsoleteAttendance.map((action) => action.id));
      queue = queue.filter((action) => !obsoleteIds.has(action.id));
      await secureState.saveQueue(queue);
      diagnostics.warn("offline_queue.worktivity_migration", "Saved attendance actions were not replayed because Worktivity now controls clock status.", {
        count: obsoleteAttendance.length,
        methods: [...new Set(obsoleteAttendance.map((action) => action.method))],
      }, { source: "sync" });
    }
    const retiredAttendanceControls = obsoleteAttendance.length;
    const withRetired = <T extends Record<string, unknown>>(result: T) => retiredAttendanceControls
      ? { ...result, retiredAttendanceControls }
      : result;
    const due = queue.filter((action) =>
      action.status === "pending"
      && (!action.nextAttemptAt || Date.parse(action.nextAttemptAt) <= now)
    );
    if (!due.length) {
      return withRetired({
        sent: 0,
        remaining: queue.length,
        needsAttention: queue.filter((action) => action.status === "needs_attention").length,
      });
    }

    try {
      // One lightweight authenticated probe per flush. This route does not
      // refresh Worktivity or Nifty and prevents one bad mutation from causing
      // repeated full-day refreshes.
      await apiRequest<{ ok: true }>("/api/work-os/desktop/session");
    } catch (error) {
      const dueIds = new Set(due.map((action) => action.id));
      const remaining = queue.map((action) => dueIds.has(action.id) ? reschedule(action, error, now) : action);
      await secureState.saveQueue(remaining);
      return withRetired({
        sent: 0,
        remaining: remaining.length,
        needsAttention: remaining.filter((action) => action.status === "needs_attention").length,
      });
    }

    const dueIds = new Set(due.map((action) => action.id));
    const remaining = queue.filter((action) => !dueIds.has(action.id));
    let sent = 0;
    for (const action of due) {
      try {
        const result = await apiRequest(action.path, {
          method: action.method,
          headers: { "Idempotency-Key": action.id },
          body: JSON.stringify(action.body),
        });
        sent += 1;
        if (action.path === "/api/work-os/me/interpret") {
          remaining.push({ ...action, status: "ready_for_review", result, nextAttemptAt: undefined, lastError: undefined });
        }
      } catch (error) {
        const next = reschedule(action, error, now);
        diagnostics.warn(
          next.status === "needs_attention" ? "offline_queue.needs_attention" : "offline_queue.retrying",
          next.lastError || "Sync failed",
          { path: action.path, attempts: next.attempts, failureKind: next.failureKind },
          { source: "sync" },
        );
        remaining.push(next);
      }
    }
    await secureState.saveQueue(remaining);
    return withRetired({
      sent,
      remaining: remaining.length,
      needsAttention: remaining.filter((action) => action.status === "needs_attention").length,
    });
  }, {}, "sync");
}
