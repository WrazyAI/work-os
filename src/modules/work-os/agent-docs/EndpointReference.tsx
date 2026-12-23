"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { AgentApiPreparedOperation, AgentApiReferenceField } from "../agent-api-reference-types";
import type { AgentApiRole } from "../agent-api-docs";
import { getAgentApiRoleModel } from "../agent-api-roles";
import CodePanel from "./CodePanel";
import CopyButton from "./CopyButton";
import styles from "./ManualDocs.module.css";

const METHODS = ["All", "GET", "POST", "PATCH", "DELETE"] as const;
type MethodFilter = (typeof METHODS)[number];

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

function behaviorLabel(operation: AgentApiPreparedOperation) {
  if (operation.operationId === "runBatch") return "Per-item results · no rollback";
  if (operation.operationId === "attachEvidence" || operation.operationId === "attachAdminTaskEvidence") {
    return "Direct write · 201";
  }
  if (operation.operationId === "logProgress" || operation.operationId === "addAdminTaskProgress") {
    return "Direct additive write · 201";
  }
  if (operation.method === "GET") return "Read only";
  if (operation.confirmation) return "Applies a stored preview once";
  if (operation.preview) return "202 preview · explicit confirm";
  if (operation.directWrite) return "Direct write";
  return "Write";
}

function InlineCode({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, index) => {
        if (part.length >= 2 && part.startsWith("`") && part.endsWith("`")) {
          return <code key={index}>{part.slice(1, -1)}</code>;
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

function resourceOf(path: string) {
  const segment = path.split("/").filter(Boolean)[0] ?? "";
  return segment.replace(/[{}]/g, "");
}

function filterOperations(
  operations: AgentApiPreparedOperation[],
  query: string,
  method: MethodFilter,
  scope: string,
) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const eligible = operations
    .map((operation, index) => ({ operation, index }))
    .filter(({ operation }) => {
      if (method !== "All" && operation.method !== method) return false;
      if (scope !== "All" && operation.scopeLabel !== scope) return false;
      return true;
    });
  if (!terms.length) return eligible.map(({ operation }) => operation);

  const scored = eligible.flatMap(({ operation, index }) => {
    const rawFields: Array<[string, number]> = [
      [operation.method, 2],
      [operation.path, 10],
      [operation.scope, 5],
      [operation.scopeLabel, 5],
      [operation.purpose, 8],
      [operation.summary, 6],
      [operation.note ?? "", 4],
      [operation.description, 2],
      ...operation.parameters.map((parameter): [string, number] => [`${parameter.name} ${parameter.location} ${parameter.description ?? ""}`, 3]),
      ...(operation.requestBody?.fields ?? []).map((field): [string, number] => [`${field.name} ${field.description ?? ""}`, 3]),
    ];
    const fields: Array<[string, number]> = rawFields.map(([text, weight]) => [text.toLowerCase(), weight]);
    const haystack = fields.map(([text]) => text).join(" ");
    if (!terms.every((term) => haystack.includes(term))) return [];
    const score = terms.reduce((total, term) => {
      let best = 0;
      for (const [text, weight] of fields) {
        if (text.includes(term)) best = Math.max(best, weight);
      }
      return total + best;
    }, 0);
    return [{ operation, index, score }];
  });
  scored.sort((left, right) => right.score - left.score || left.index - right.index);
  return scored.map(({ operation }) => operation);
}

function FieldList({
  fields,
  showRequired = true,
}: {
  fields: Array<AgentApiReferenceField | (AgentApiReferenceField & { location?: string })>;
  showRequired?: boolean;
}) {
  return (
    <ul className={styles.fieldList}>
      {fields.map((field) => {
        const location = "location" in field ? field.location : undefined;
        return (
          <li key={`${location ?? ""}-${field.name}`} className={styles.fieldItem}>
            <div className={styles.fieldHead}>
              <code className={styles.fieldName}>{field.name}</code>
              {location ? <span className={styles.locationBadge}>{location}</span> : null}
              <span className={styles.fieldType}>{field.type}</span>
              {showRequired ? (
                <span className={field.required ? styles.tagRequired : styles.tagOptional}>
                  {field.required ? "required" : "optional"}
                </span>
              ) : null}
            </div>
            {field.constraints ? <span className={styles.fieldConstraints}>{field.constraints}</span> : null}
            {field.description ? <p className={styles.fieldDescription}><InlineCode text={field.description} /></p> : null}
          </li>
        );
      })}
    </ul>
  );
}

export default function EndpointReference({
  role,
  operations,
  baseUrl,
  initialOperation,
  mode,
}: {
  role: AgentApiRole;
  operations: AgentApiPreparedOperation[];
  baseUrl: string;
  initialOperation?: string | null;
  mode: "landing" | "guide";
}) {
  const roleModel = getAgentApiRoleModel(role);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<MethodFilter>("All");
  const [scope, setScope] = useState("All");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() => (
    initialOperation && operations.some((operation) => operation.slug === initialOperation)
      ? initialOperation
      : null
  ));
  const searchRef = useRef<HTMLInputElement>(null);
  const pendingFocusRef = useRef<string | null>(null);

  const scopeOptions = useMemo(
    () => [...new Set(operations.map((operation) => operation.scopeLabel))],
    [operations],
  );

  const filtered = useMemo(
    () => filterOperations(operations, query, method, scope),
    [method, operations, query, scope],
  );

  function writeOperationToUrl(slug: string | null) {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set("operation", slug);
    else url.searchParams.delete("operation");
    if (!slug && url.hash.startsWith("#endpoint-")) url.hash = "";
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (initialOperation) return;
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash.startsWith("endpoint-")) return;
    const match = operations.find((operation) => operation.anchor === hash);
    if (!match) return;
    // Only on mount: the hash is an entry point, not an ongoing state owner.
    const frame = window.requestAnimationFrame(() => setSelectedSlug(match.slug));
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateFilters(patch: { query?: string; method?: MethodFilter; scope?: string }) {
    const nextQuery = patch.query ?? query;
    const nextMethod = patch.method ?? method;
    const nextScope = patch.scope ?? scope;
    setQuery(nextQuery);
    setMethod(nextMethod);
    setScope(nextScope);
    if (!selectedSlug) return;
    const next = filterOperations(operations, nextQuery, nextMethod, nextScope);
    if (next.some((operation) => operation.slug === selectedSlug)) return;
    setSelectedSlug(null);
    writeOperationToUrl(null);
  }

  useEffect(() => {
    const slug = pendingFocusRef.current;
    if (!slug) return;
    pendingFocusRef.current = null;
    const trigger = document.getElementById(`endpoint-${slug}-trigger`);
    document.getElementById(`endpoint-${slug}`)?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    trigger?.focus({ preventScroll: true });
  }, [selectedSlug]);

  function toggleOperation(operation: AgentApiPreparedOperation) {
    const next = selectedSlug === operation.slug ? null : operation.slug;
    setSelectedSlug(next);
    writeOperationToUrl(next);
  }

  function openRelated(operation: AgentApiPreparedOperation) {
    if (selectedSlug === operation.slug) return;
    // Clear only the active filters that hide the related operation so its detail can render.
    const nextMethod = method !== "All" && operation.method !== method ? "All" : method;
    const nextScope = scope !== "All" && operation.scopeLabel !== scope ? "All" : scope;
    const visible = filterOperations(operations, query, nextMethod, nextScope).some(
      (candidate) => candidate.slug === operation.slug,
    );
    const nextQuery = visible ? query : "";
    if (nextQuery !== query) setQuery(nextQuery);
    if (nextMethod !== method) setMethod(nextMethod);
    if (nextScope !== scope) setScope(nextScope);
    pendingFocusRef.current = operation.slug;
    setSelectedSlug(operation.slug);
    writeOperationToUrl(operation.slug);
  }

  function clearFilters() {
    setQuery("");
    setMethod("All");
    setScope("All");
    setSelectedSlug(null);
    writeOperationToUrl(null);
    window.requestAnimationFrame(() => searchRef.current?.focus());
  }

  function focusRow(index: number) {
    const target = filtered[index];
    if (!target) return;
    document.getElementById(`${target.anchor}-trigger`)?.focus();
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (query) updateFilters({ query: "" });
      else searchRef.current?.blur();
      return;
    }
    if (event.key === "ArrowDown" && filtered.length) {
      event.preventDefault();
      focusRow(0);
      return;
    }
    if (event.key === "Enter" && query.trim() && filtered.length) {
      event.preventDefault();
      toggleOperation(filtered[0]);
    }
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusRow(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index === 0) searchRef.current?.focus();
      else focusRow(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusRow(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusRow(filtered.length - 1);
    }
  }

  function errorCodes(status: string) {
    return [...new Set(roleModel.errors.filter((error) => String(error.status) === status).map((error) => error.code))];
  }

  function shareLink(operation: AgentApiPreparedOperation) {
    const url = new URL(window.location.href);
    url.searchParams.set("operation", operation.slug);
    if (mode === "landing") {
      if (role === "admin") url.searchParams.set("role", "admin");
      else url.searchParams.delete("role");
    }
    return `${url.origin}${url.pathname}${url.search}#${operation.anchor}`;
  }

  const headingTitle = mode === "guide" ? "Endpoint reference" : "Endpoints";

  return (
    <section
      id="endpoints"
      className={`${styles.referenceSection} ${mode === "guide" ? styles.referenceSectionGuide : ""}`}
      aria-labelledby="endpoints-title"
      data-guide-section={mode === "guide" ? "endpoints" : undefined}
    >
      {mode === "landing" ? <p className={styles.kicker}>02 / Reference</p> : null}
      <div className={styles.referenceHead}>
        <div>
          <h2 id="endpoints-title" className={styles.referenceTitle}>
            {headingTitle}
            <span className={styles.countBadge} aria-hidden="true">{filtered.length}</span>
          </h2>
          <p className={styles.referenceIntro}>
            Search by path, method, scope, or purpose. Open a row for parameters, examples, and errors.
          </p>
        </div>
        <label className={styles.searchBox}>
          <span className={styles.searchIcon} aria-hidden="true">⌕</span>
          <span className={styles.srOnly}>Filter endpoints</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => updateFilters({ query: event.target.value })}
            onKeyDown={onSearchKeyDown}
            placeholder="Find a path, scope, or purpose"
            autoComplete="off"
            spellCheck={false}
            aria-controls="endpoint-list"
          />
          <kbd aria-hidden="true">/</kbd>
        </label>
      </div>

      <noscript>
        <p className={styles.noscriptNote}>
          Interactive filters and endpoint details need JavaScript. The endpoint list remains below, and the full contract is available in the{" "}
          <a href={new URL(roleModel.openapiUrl).pathname}>OpenAPI schema</a> and the{" "}
          <a href={roleModel.guidePath}>role guide</a>.
        </p>
      </noscript>
      <div className={styles.referenceControls}>
        <div className={styles.methodFilters} role="group" aria-label="Filter endpoints by HTTP method">
          {METHODS.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-pressed={method === candidate}
              onClick={() => updateFilters({ method: candidate })}
            >
              {candidate}
            </button>
          ))}
        </div>
        <label className={styles.scopeFilter}>
          <span>Scope</span>
          <select value={scope} onChange={(event) => updateFilters({ scope: event.target.value })}>
            <option value="All">All scopes</option>
            {scopeOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </label>
        <p className={styles.resultCount} role="status" aria-live="polite">
          {filtered.length === operations.length
            ? `${operations.length} operations`
            : `${filtered.length} of ${operations.length} operations`}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState} role="status">
          <p className={styles.emptyTitle}>No endpoints match those filters.</p>
          <p>Try a shorter search, another scope, or clear the filters.</p>
          <button type="button" className={styles.emptyAction} onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      ) : (
        <ul id="endpoint-list" className={styles.endpointList}>
          {filtered.map((operation, index) => {
            const isOpen = selectedSlug === operation.slug;
            const related = operations.filter((candidate) => (
              candidate.slug !== operation.slug &&
              resourceOf(candidate.path) === resourceOf(operation.path)
            ));
            const successResponses = operation.responses.filter((response) => /^2\d\d$/.test(response.status));
            const primarySuccess = successResponses[0];
            const errorResponses = operation.responses.filter((response) => !/^2\d\d$/.test(response.status));
            const detailId = `${operation.anchor}-detail`;
            return (
              <li key={operation.slug} id={operation.anchor} className={styles.endpointItem}>
                <button
                  id={`${operation.anchor}-trigger`}
                  type="button"
                  className={styles.endpointRow}
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? detailId : undefined}
                  onClick={() => toggleOperation(operation)}
                  onKeyDown={(event) => onRowKeyDown(event, index)}
                >
                  <span className={styles.endpointMethod}>{operation.method}</span>
                  <code className={styles.endpointPath}>{operation.path}</code>
                  <span className={styles.endpointScope}>{operation.scopeLabel}</span>
                  <span className={styles.endpointChevron} aria-hidden="true"><span className={styles.endpointChevronGlyph}>+</span></span>
                </button>
                {isOpen ? (
                  <div
                    id={detailId}
                    role="region"
                    aria-labelledby={`${operation.anchor}-trigger`}
                    className={styles.endpointDetail}
                  >
                    <div className={styles.detailTop}>
                      <div className={styles.detailSummary}>
                        <p className={styles.detailPurpose}><InlineCode text={operation.purpose} /></p>
                        {operation.description && operation.description !== operation.purpose ? (
                          <p className={styles.detailDescription}><InlineCode text={operation.description} /></p>
                        ) : null}
                        {operation.note ? <p className={styles.detailNote}><InlineCode text={operation.note} /></p> : null}
                      </div>
                      <div className={styles.detailActions}>
                        <CopyButton
                          text={`${baseUrl}${operation.path}`}
                          label={`Copy ${operation.method} ${operation.path} URL`}
                          idleLabel="Copy URL"
                          copiedLabel="✓ URL copied"
                          errorLabel="Copy failed"
                        />
                        <CopyButton
                          getText={() => shareLink(operation)}
                          label={`Copy link to ${operation.method} ${operation.path}`}
                          idleLabel="Copy link"
                          copiedLabel="✓ Link copied"
                          errorLabel="Copy failed"
                        />
                      </div>
                    </div>

                    <dl className={styles.detailFacts}>
                      <div>
                        <dt>Scope</dt>
                        <dd><code>{operation.scopeLabel}</code></dd>
                      </div>
                      <div>
                        <dt>Auth</dt>
                        <dd>{operation.auth === "public" ? "Public" : `Bearer ${role === "admin" ? "wos_admin_…" : "wos_agent_…"}`}</dd>
                      </div>
                      <div>
                        <dt>Idempotency</dt>
                        <dd>{operation.requiresIdempotency ? "Required on every write" : "Not needed for reads"}</dd>
                      </div>
                      <div>
                        <dt>Behavior</dt>
                        <dd>{behaviorLabel(operation)}{operation.paginated ? " · cursor paginated" : ""}</dd>
                      </div>
                    </dl>

                    <div className={styles.detailGrid}>
                      <div className={styles.detailSpec}>
                        <div>
                          <h3 className={styles.detailSubhead}>Parameters</h3>
                          {operation.parameters.length ? (
                            <FieldList fields={operation.parameters} />
                          ) : (
                            <p className={styles.detailEmpty}>No path, query, or header parameters.</p>
                          )}
                        </div>

                        <div>
                          <h3 className={styles.detailSubhead}>Request body</h3>
                          {operation.requestBody ? (
                            <>
                              <p className={styles.bodyMeta}>
                                <code>{operation.requestBody.contentType}</code>
                                <span>{operation.requestBody.required ? "required" : "optional"}</span>
                              </p>
                              {operation.requestBody.fields.length ? (
                                <FieldList fields={operation.requestBody.fields} />
                              ) : (
                                <p className={styles.detailEmpty}>See the schema description for the request shape.</p>
                              )}
                            </>
                          ) : (
                            <p className={styles.detailEmpty}>No request body.</p>
                          )}
                        </div>

                        <div>
                          <h3 className={styles.detailSubhead}>Success response</h3>
                          {successResponses.length ? (
                            <ul className={styles.responseList}>
                              {successResponses.map((response) => (
                                <li key={response.status}>
                                  <div className={styles.responseHead}>
                                    <code className={styles.statusCode}>{response.status}</code>
                                    <span><InlineCode text={response.description} /></span>
                                  </div>
                                  {response.contentType ? <span className={styles.responseType}>{response.contentType}</span> : null}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className={styles.detailEmpty}>See response codes below.</p>
                          )}
                          {primarySuccess && primarySuccess.fields.length ? (
                            <details className={styles.schemaDetails}>
                              <summary>
                                Response fields
                                <span className={styles.summaryCount}>{primarySuccess.fields.length}</span>
                              </summary>
                              <FieldList fields={primarySuccess.fields} showRequired={false} />
                            </details>
                          ) : null}
                        </div>

                        {errorResponses.length ? (
                          <div>
                            <h3 className={styles.detailSubhead}>Errors</h3>
                            <ul className={styles.errorList}>
                              {errorResponses.map((response) => {
                                const codes = errorCodes(response.status);
                                return (
                                  <li key={response.status}>
                                    <code className={styles.statusCode}>{response.status}</code>
                                    <div>
                                      <p><InlineCode text={response.description} /></p>
                                      {codes.length ? (
                                        <p className={styles.errorCodes}>
                                          {codes.map((code) => <code key={code}>{code}</code>)}
                                        </p>
                                      ) : null}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                            <a className={styles.inlineLink} href={`${roleModel.guidePath}#errors`}>
                              Error recovery in the guide <span aria-hidden="true">↗</span>
                            </a>
                          </div>
                        ) : null}

                        {related.length ? (
                          <div>
                            <h3 className={styles.detailSubhead}>Related operations</h3>
                            <div className={styles.relatedList}>
                              {related.map((candidate) => (
                                <button
                                  key={candidate.slug}
                                  type="button"
                                  className={styles.relatedButton}
                                  aria-label={`Open related operation ${candidate.method} ${candidate.path}`}
                                  onClick={() => openRelated(candidate)}
                                >
                                  <span>{candidate.method}</span>
                                  <code>{candidate.path}</code>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <div className={styles.detailExamples}>
                        <div>
                          <h3 className={styles.detailSubhead}>Request example</h3>
                          <CodePanel
                            html={operation.requestExampleHtml}
                            text={operation.requestExampleText}
                            label="cURL"
                            copyLabel={`Copy request example for ${operation.method} ${operation.path}`}
                          />
                        </div>
                        {operation.successExampleHtml && operation.successExampleText ? (
                          <div>
                            <h3 className={styles.detailSubhead}>Example success response · {operation.successStatus}</h3>
                            <CodePanel
                              html={operation.successExampleHtml}
                              text={operation.successExampleText}
                              label={`Example ${operation.successStatus} response`}
                              copyLabel={`Copy ${operation.successStatus} response example`}
                            />
                          </div>
                        ) : operation.successStatus ? (
                          <p className={styles.detailEmpty}>The success response is not JSON; see the response description.</p>
                        ) : null}
                        <p className={styles.exampleNote}>
                          Examples use synthetic IDs. Nothing is sent from this page.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
