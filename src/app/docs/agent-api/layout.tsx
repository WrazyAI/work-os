import type { ReactNode } from "react";
import DocsFooter from "@/modules/work-os/agent-docs/DocsFooter";
import styles from "@/modules/work-os/agent-docs/ManualDocs.module.css";

export default function AgentApiDocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell} data-manual-docs="">
      {children}
      <DocsFooter />
    </div>
  );
}
