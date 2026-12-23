import { apiRequest, apiRequestRaw } from "../../api";
import type {
  Page, PayrollAuditFilters, PayrollAuditPage, PayrollCitation, PayrollCommand, PayrollDayResult, PayrollDeleteResult,
  PayrollEvidenceCard, PayrollFinding, PayrollReview, PayrollRosterPage, PayrollRun,
} from "@wrazy/work-os-shared/payroll/contracts";

const base = "/api/work-os/admin/payroll";
export const AUDIT_PAGE_SIZE = 50;
export const desktopPayrollKey = (organizationId: string, userId: string) => ["work-os", "admin", "payroll", organizationId, userId] as const;

function pathWith(path: string, fields: Record<string, string | null>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) if (value) query.set(key, value);
  return query.size ? `${path}?${query}` : path;
}

const reviewPath = (id: string) => `${base}/reviews/${encodeURIComponent(id)}`;

/** Read every page of a cursor list. A cursor that repeats means the list is
 * not advancing: fail instead of returning a total that looks complete. */
async function everyPage<T extends Page<unknown>>(read: (cursor: string | null) => Promise<T>, failure: string) {
  const items: T["items"] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  let page: T;
  do {
    page = await read(cursor);
    items.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error(failure);
    if (cursor) seen.add(cursor);
  } while (cursor);
  return { ...page, items } as T;
}

/** The first match on any page, reading no further than it has to. */
export async function findOnAnyPage<Row>(read: (cursor: string | null) => Promise<Page<Row>>, matches: (row: Row) => boolean, failure: string): Promise<Row | null> {
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (;;) {
    const page: Page<Row> = await read(cursor);
    const match = page.items.find(matches);
    if (match) return match;
    cursor = page.nextCursor;
    if (!cursor) return null;
    if (seen.has(cursor)) throw new Error(failure);
    seen.add(cursor);
  }
}

export function desktopPayroll(organizationId: string) {
  const get = <T>(path: string, signal?: AbortSignal) => apiRequest<T>(path,
    { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : undefined }, { organizationId });
  const post = <T>(path: string, body: object, timeoutMs = 20_000) => apiRequest<T>(path,
    { method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) }, { organizationId });
  const audits = (filters: PayrollAuditFilters, cursor: string | null, signal?: AbortSignal) =>
    get<PayrollAuditPage>(pathWith(base, {
      view: "audits", limit: String(AUDIT_PAGE_SIZE), q: filters.q ?? null, status: filters.status ?? null,
      from: filters.from ?? null, through: filters.through ?? null, payDate: filters.payDate ?? null, cursor,
    }), signal);
  const findingsPage = (id: string, status: string, cursor: string | null, signal?: AbortSignal, revision?: number) =>
    get<Page<PayrollFinding>>(pathWith(`${reviewPath(id)}/findings`, {
      status, cursor, limit: "100", revision: revision === undefined ? null : String(revision),
    }), signal);
  return {
    /** Every person who can be audited for the pay date, across all pages, so
     * the employee search never answers from a partial list. */
    candidates: (payDate: string, signal?: AbortSignal) =>
      everyPage((cursor) => get<PayrollRosterPage>(pathWith(base, { payDate, cursor }), signal),
        "The employee list could not be fully loaded. Try again."),
    /** Every retained audit across pay periods, newest first. */
    audits,
    /** The retained audit for exactly this person and window, if there is one. */
    existing: (person: { personId: string; displayName: string }, from: string, through: string, signal?: AbortSignal) =>
      findOnAnyPage((cursor) => audits({ q: person.displayName.trim().slice(0, 80), from, through }, cursor, signal),
        (row) => row.personId === person.personId && row.window.from === from && row.window.through === through,
        "Existing audits could not be fully checked."),
    /** Approved minutes for servers that do not report the total themselves. */
    approvedMinutes: async (filters: PayrollAuditFilters, signal?: AbortSignal) => {
      const { items } = await everyPage((cursor) => audits({ ...filters, status: "approved" }, cursor, signal),
        "Approved hours could not be fully loaded. Try again.");
      return items.reduce((sum, row) => sum + row.totals.approved, 0);
    },
    review: (id: string, signal?: AbortSignal) => get<PayrollReview>(reviewPath(id), signal),
    deleteAudit: (id: string, requestKey: string) =>
      post<PayrollDeleteResult>(`${reviewPath(id)}/delete`, { requestKey }),
    days: (id: string, signal?: AbortSignal) => get<Page<PayrollDayResult>>(`${reviewPath(id)}/days?limit=100`, signal),
    findings: findingsPage,
    citation: (id: string, citation: PayrollCitation, signal?: AbortSignal) =>
      get<PayrollEvidenceCard>(pathWith(`${reviewPath(id)}/citations`, {
        type: citation.type, id: citation.id, revision: String(citation.revision),
      }), signal),
    findingsAll: (id: string, signal?: AbortSignal, revision?: number) =>
      everyPage((cursor) => findingsPage(id, "", cursor, signal, revision), "Findings could not be fully loaded. Retry the review."),
    start: (input: { personId: string; payDate: string; requestKey: string; from?: string; through?: string }) => post<PayrollRun>(base, input),
    advance: (runId: string) => post(`${base}/runs/${encodeURIComponent(runId)}`, { action: "advance" }, 60_000),
    cancel: (runId: string, rowVersion: string) => post(`${base}/runs/${encodeURIComponent(runId)}`, { action: "cancel", rowVersion }),
    decide: (id: string, input: PayrollCommand & { findingIds: string[]; action: "payable" | "excluded" | "acknowledged" | "corrected"; note?: string; correction?: string }) =>
      post<PayrollReview>(`${reviewPath(id)}/decisions`, input),
    approve: (id: string, input: PayrollCommand & { note: string }) =>
      post(`${reviewPath(id)}/approve`, input, 100_000),
    attestUsage: (id: string, input: PayrollCommand & { status: "used" | "not_used"; note?: string }) =>
      post<PayrollReview>(`${reviewPath(id)}/usage`, input),
    reopen: (id: string, input: PayrollCommand & { reason: string }) =>
      post<PayrollReview>(`${reviewPath(id)}/reopen`, input),
    previewFrame: async (id: string, findingKey: string, summaryId: string, reason: string) => {
      if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("preview-admin")) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600"><rect width="960" height="600" fill="#20262b"/><rect width="960" height="34" fill="#2c343a"/><circle cx="18" cy="17" r="5" fill="#68737b"/><circle cx="36" cy="17" r="5" fill="#68737b"/><circle cx="54" cy="17" r="5" fill="#68737b"/><g fill="#4a5963"><rect x="40" y="80" width="220" height="470" rx="8"/><rect x="290" y="92" width="580" height="18" rx="4"/><rect x="290" y="132" width="420" height="14" rx="4"/><rect x="290" y="162" width="540" height="14" rx="4"/><rect x="290" y="192" width="360" height="14" rx="4"/></g><rect x="290" y="240" width="580" height="2" fill="#3a4650"/><text x="48" y="580" fill="#8d958a" font-family="Inter, sans-serif" font-size="15">Synthetic evidence frame — ${summaryId.slice(0, 8)}</text></svg>`;
        return new Blob([svg], { type: "image/svg+xml" });
      }
      const response = await apiRequestRaw(`${reviewPath(id)}/findings/${encodeURIComponent(findingKey)}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary_id: summaryId, reason, request_key: crypto.randomUUID() }),
      }, { timeoutMs: 30_000, organizationId });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error || "The evidence frame could not be opened.");
      }
      return response.blob();
    },
  };
}
