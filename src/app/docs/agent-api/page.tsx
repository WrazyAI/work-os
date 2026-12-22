import type { Metadata } from "next";
import Link from "next/link";
import { AGENT_API_GUIDE_PATH, ADMIN_AGENT_API_GUIDE_PATH } from "@/modules/work-os/agent-api-docs";
import styles from "@/modules/work-os/admin-agent-docs/GuideNavigation.module.css";

export const metadata: Metadata = {
  title: "Agent API",
  description: "Choose the Work OS Agent API guide for employee or administrator tokens.",
  robots: { index: true, follow: true },
  alternates: { canonical: "https://app.wrazyhq.com/docs/agent-api" },
};

export default function AgentApiDocsPage() {
  return (
    <div className={styles.chooser}>
      <h1>Work OS Agent API</h1>
      <p>Choose the guide for your token. Start with GET /me on the matching API to check your identity and scopes.</p>
      <nav aria-label="Agent API guides">
        <ul>
          <li>
            <Link href={AGENT_API_GUIDE_PATH}>Employee guide</Link>
            <p>Use a <code>wos_agent_</code> token to work as one employee. Scopes control which tasks, progress notes, and evidence you can read or change.</p>
          </li>
          <li>
            <Link href={ADMIN_AGENT_API_GUIDE_PATH}>Administrator guide</Link>
            <p>Use a <code>wos_admin_</code> token for organization-wide access within its scopes. Task changes and report decisions require confirmation. Progress notes and evidence are added immediately.</p>
          </li>
        </ul>
      </nav>
    </div>
  );
}
