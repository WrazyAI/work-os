import Link from "next/link";
import type { ReactNode } from "react";
import {
  ADMIN_AGENT_API_GUIDE_PATH,
  AGENT_API_GUIDE_PATH,
  type AgentApiRole,
} from "../agent-api-docs";
import { getAgentApiRoleModel } from "../agent-api-roles";
import CopyButton from "./CopyButton";
import DocsHeader from "./DocsHeader";
import GuideNav from "./GuideNav";
import GuidePager from "./GuidePager";
import styles from "./ManualDocs.module.css";

function apiPath(url: string) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function Breakable({ value }: { value: string }) {
  const parts = value.split(/([/.?&=:])/);
  return (
    <>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`}>
          {part}
          {/^[/.?&=:]$/.test(part) ? <wbr /> : null}
        </span>
      ))}
    </>
  );
}

export default function GuidePageLayout({
  role,
  signedIn,
  children,
}: {
  role: AgentApiRole;
  signedIn: boolean;
  children: ReactNode;
}) {
  const model = getAgentApiRoleModel(role);
  const openApiHref = apiPath(model.openapiUrl);
  const landingHref = role === "admin" ? "/docs/agent-api?role=admin" : "/docs/agent-api";

  return (
    <>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <DocsHeader
        role={role}
        signedIn={signedIn}
        links={[
          { label: "First request", href: "#first-call" },
          { label: "Endpoints", href: "#endpoints" },
          { label: "OpenAPI", href: model.openapiUrl, external: true },
        ]}
      />
      <main id="main-content" className={styles.guideMain}>
        <header className={styles.guideMasthead}>
          <div className={styles.mastheadTop}>
            <p className={styles.eyebrow}>{model.eyebrow}</p>
            <div className={styles.mastheadControls}>
              <Link className={styles.mastheadHome} href={landingHref} prefetch={false}>API overview</Link>
              <nav className={styles.guideSwitch} aria-label="Switch Agent API guide">
                <Link href={AGENT_API_GUIDE_PATH} prefetch={false} aria-current={role === "employee" ? "page" : undefined}>
                  Employee guide
                </Link>
                <Link href={ADMIN_AGENT_API_GUIDE_PATH} prefetch={false} aria-current={role === "admin" ? "page" : undefined}>
                  Administrator guide
                </Link>
              </nav>
            </div>
          </div>
          <h1 className={styles.guideTitle}>
            {model.title}<span className={styles.h1Dot}>.</span>
            <span className={styles.versionTag}>{model.version}</span>
          </h1>
          <p className={styles.guideLede}>{model.lede}</p>
          <dl className={styles.guideMeta}>
            <div>
              <dt>REST base</dt>
              <dd>
                <code>{model.baseUrl}</code>
                <CopyButton
                  text={model.baseUrl}
                  label="Copy REST base URL"
                  idleLabel="Copy"
                  copiedLabel="Copied"
                  errorLabel="Failed"
                  variant="link"
                  successAnnouncement="REST base URL copied to the clipboard."
                />
              </dd>
            </div>
            <div>
              <dt>Token</dt>
              <dd><code>{model.tokenPrefix}…</code></dd>
            </div>
            <div>
              <dt>Env</dt>
              <dd><code>{model.envVar}</code></dd>
            </div>
            <div>
              <dt>Schema</dt>
              <dd><a className={styles.metaLink} href={openApiHref} target="_blank" rel="noreferrer">OpenAPI <span aria-hidden="true">↗</span></a></dd>
            </div>
          </dl>
        </header>

        <div className={styles.guideGrid}>
          <GuideNav sections={model.sections} />
          <div className={styles.guideColumn}>
            {children}
            <GuidePager sections={model.sections} />
          </div>
          <aside className={styles.quickRef} aria-label="Quick reference">
            <p className={styles.railLabel}>Quick reference</p>
            <dl className={styles.quickRefList}>
              <div>
                <dt>Token prefix</dt>
                <dd><code>{model.tokenPrefix}…</code></dd>
              </div>
              <div>
                <dt>Environment</dt>
                <dd>
                  <code>{model.envVar}</code>
                  {model.legacyEnvVar ? (
                    <span className={styles.quickRefNote}>Legacy: <code>{model.legacyEnvVar}</code></span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>REST base</dt>
                <dd><code><Breakable value={model.baseUrl} /></code></dd>
              </div>
              <div>
                <dt>MCP</dt>
                <dd><code><Breakable value={model.mcpUrl} /></code></dd>
                <CopyButton
                  text={model.mcpUrl}
                  label="Copy MCP endpoint URL"
                  idleLabel="Copy MCP URL"
                  copiedLabel="✓ Copied"
                  errorLabel="Copy failed"
                  variant="link"
                  successAnnouncement="MCP endpoint URL copied to the clipboard."
                />
              </div>
            </dl>
            <div className={styles.quickRefLinks}>
              <a href={openApiHref} target="_blank" rel="noreferrer">OpenAPI schema <span aria-hidden="true">↗</span></a>
              <a href={model.llmsPath}>
                Agent instructions <span className={styles.quickRefMono}>llms.txt</span>
              </a>
              <Link href={landingHref} prefetch={false}>All API docs <span aria-hidden="true">↗</span></Link>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
