"use client";

import Link from "next/link";
import { useState } from "react";
import type { AgentApiRole } from "../agent-api-docs";
import type { PreparedAgentDocs } from "../agent-docs-data";
import { getAgentApiRoleModel } from "../agent-api-roles";
import WorkOsViewModeForm from "../WorkOsViewModeForm";
import CodeTabs from "./CodeTabs";
import CopyButton from "./CopyButton";
import CopyPrompt from "./CopyPrompt";
import DocsHeader from "./DocsHeader";
import EndpointReference from "./EndpointReference";
import RoleSwitch from "./RoleSwitch";
import styles from "./ManualDocs.module.css";

const LANDING_NOTES: Record<AgentApiRole, Array<{ label: string; title: string; body: string; href: string; link: string }>> = {
  employee: [
    {
      label: "Scope",
      title: "One person, explicit scopes.",
      body: "The token resolves to one employee in one workspace. Read, write, progress, and evidence scopes never imply each other.",
      href: "/docs/agent-api/user#access",
      link: "Access model",
    },
    {
      label: "Retry",
      title: "Writes are retry-safe.",
      body: "Send an Idempotency-Key on every write. A replay returns the stored response; a different body under the same key conflicts.",
      href: "/docs/agent-api/user#limits",
      link: "Idempotency and limits",
    },
    {
      label: "Evidence",
      title: "Completion stays explicit.",
      body: "Progress notes are context. Tasks with an expected outcome or definition of done need a completion file before they close.",
      href: "/docs/agent-api/user#evidence",
      link: "Progress and evidence",
    },
  ],
  admin: [
    {
      label: "Boundary",
      title: "Organization reads, explicit writes.",
      body: "Read scopes span the organization. Consequential task changes and EOD decisions return a preview instead of writing.",
      href: "/docs/agent-api/admin#preview-confirm",
      link: "Preview and confirm",
    },
    {
      label: "Confirm",
      title: "Only an approved preview applies.",
      body: "Confirm with the same administrator token within fifteen minutes. A changed target returns preview_stale and writes nothing.",
      href: "/docs/agent-api/admin#preview-confirm",
      link: "Confirmation rules",
    },
    {
      label: "Direct",
      title: "Additive writes post immediately.",
      body: "Progress notes and evidence attach directly with tasks:write. Evidence can satisfy a completion gate, but never completes the task itself.",
      href: "/docs/agent-api/admin#tasks",
      link: "Task actions",
    },
  ],
};

export default function AgentApiLanding({
  signedIn,
  initialRole,
  initialOperation,
  docs,
}: {
  signedIn: boolean;
  initialRole: AgentApiRole;
  initialOperation?: string | null;
  docs: Record<AgentApiRole, PreparedAgentDocs>;
}) {
  const [role, setRole] = useState<AgentApiRole>(initialRole);
  const [operation, setOperation] = useState<string | null>(initialOperation ?? null);
  const model = getAgentApiRoleModel(role);
  const prepared = docs[role];
  const notes = LANDING_NOTES[role];

  function chooseRole(next: AgentApiRole) {
    if (next === role) return;
    const url = new URL(window.location.href);
    if (next === "admin") url.searchParams.set("role", "admin");
    else url.searchParams.delete("role");
    url.searchParams.delete("operation");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    setOperation(null);
    setRole(next);
  }

  return (
    <>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <DocsHeader role={role} signedIn={signedIn} />
      <main id="main-content" className={styles.landingMain}>
        <section className={styles.hero} aria-labelledby="agent-api-title">
          <div className={styles.heroMain}>
            <p className={styles.eyebrow}>
              Work OS <span aria-hidden="true">/</span> REST + MCP
            </p>
            <h1 id="agent-api-title" className={styles.heroTitle}>
              <span>Agent API<span className={styles.h1Dot}>.</span></span>
              <span className={styles.versionTag}>{model.version}</span>
            </h1>
            <p className={styles.heroLede}>
              Connect an agent to Work OS. Choose the role that matches your token to get the right endpoints and permissions.
            </p>
          </div>

          <aside className={styles.accessPanel} aria-label="API access and agent setup">
            <RoleSwitch role={role} onChange={chooseRole} />
            <p className={styles.boundary} aria-live="polite">{model.boundary}</p>
            <p className={styles.roleFacts}>
              <code>{model.tokenPrefix}…</code>
              <span aria-hidden="true">·</span>
              <code>{model.envVar}</code>
            </p>
            <div className={styles.accessLinks}>
              <Link href={model.guidePath} prefetch={false}>
                {model.guideLabel} <span aria-hidden="true">↗</span>
              </Link>
              <CopyButton
                key={role}
                text={model.mcpUrl}
                label="Copy MCP endpoint URL"
                idleLabel="Copy MCP URL"
                copiedLabel="✓ Copied"
                errorLabel="Copy failed"
                variant="link"
                successAnnouncement={`${model.roleLabel} MCP URL copied to the clipboard.`}
              />
            </div>
            <CopyPrompt key={role} role={role} titleTag="h2" />
          </aside>
        </section>

        <section id="quickstart" className={styles.quickstart} aria-labelledby="quickstart-title">
          <div className={styles.quickstartCopy}>
            <p className={styles.kicker}>01 / Quickstart</p>
            <h2 id="quickstart-title" className={styles.sectionTitle}>Check your token.</h2>
            <ol className={styles.setupSteps}>
              {model.setupSteps.map((step, index) => (
                <li key={step.title}>
                  <span className={styles.stepIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className={styles.quickstartActions}>
              {model.settings.kind === "employee-link" ? (
                <Link className={styles.actionButton} href={model.settings.href} prefetch={false}>
                  {model.settings.label} <span aria-hidden="true">↗</span>
                </Link>
              ) : (
                <WorkOsViewModeForm
                  mode="admin"
                  next={model.settings.next}
                  formClassName={styles.inlineForm}
                  buttonClassName={styles.actionButton}
                  ariaLabel="Open Administration settings in the administrator view"
                >
                  {model.settings.label} <span aria-hidden="true">↗</span>
                </WorkOsViewModeForm>
              )}
              <a className={styles.smallLink} href={`${model.guidePath}#get-token`}>
                Token setup details
              </a>
            </div>
          </div>
          <CodeTabs resetKey={role} quickstart={prepared.quickstart} />
        </section>

        <EndpointReference
          key={role}
          role={role}
          operations={prepared.operations}
          baseUrl={model.baseUrl}
          initialOperation={operation}
          mode="landing"
        />

        <section className={styles.landingNotes} aria-label="Before you write">
          {notes.map((note) => (
            <div key={note.label} className={styles.landingNote}>
              <p className={styles.noteLabel}>{note.label}</p>
              <h2>{note.title}</h2>
              <p>{note.body}</p>
              <a href={note.href}>{note.link} <span aria-hidden="true">↗</span></a>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
