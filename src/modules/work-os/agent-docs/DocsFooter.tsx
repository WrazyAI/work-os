import Link from "next/link";
import {
  ADMIN_AGENT_API_LLMS_PATH,
  ADMIN_AGENT_API_OPENAPI_URL,
  AGENT_API_LLMS_PATH,
  AGENT_API_OPENAPI_URL,
} from "../agent-api-docs";
import styles from "./ManualDocs.module.css";

function apiPath(url: string) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export default function DocsFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <span>WrazyAI, LLC</span>
          <span className={styles.footerNote}>Work OS / Developer docs</span>
        </div>
        <nav className={styles.footerMachine} aria-label="Machine-readable documentation">
          <span className={styles.footerLabel}>OpenAPI</span>
          <a href={apiPath(AGENT_API_OPENAPI_URL)}>Employee</a>
          <a href={apiPath(ADMIN_AGENT_API_OPENAPI_URL)}>Administrator</a>
          <span className={styles.footerSep} aria-hidden="true">·</span>
          <span className={styles.footerLabel}>Agent instructions</span>
          <a href={AGENT_API_LLMS_PATH}>Employee</a>
          <a href={ADMIN_AGENT_API_LLMS_PATH}>Administrator</a>
        </nav>
        <nav className={styles.footerLegal} aria-label="Legal and support">
          <Link href="/privacy" prefetch={false}>Privacy Policy</Link>
          <Link href="/terms" prefetch={false}>Terms of Service</Link>
          <a href="mailto:info@wrazyhq.com">Contact</a>
        </nav>
      </div>
      <div className={styles.footerSub}>
        <span>Agent API v1</span>
        <span className={styles.footerSep} aria-hidden="true">·</span>
        <span>REST + MCP</span>
        <span className={styles.footerSep} aria-hidden="true">·</span>
        <span>Examples use synthetic data</span>
      </div>
    </footer>
  );
}
