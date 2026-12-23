"use client";

import type { AgentApiGuideSection } from "../agent-api-docs";
import { useActiveGuideSection } from "./useActiveGuideSection";
import styles from "./ManualDocs.module.css";

export default function GuidePager({ sections }: { sections: readonly AgentApiGuideSection[] }) {
  const active = useActiveGuideSection(sections);
  const index = sections.findIndex((section) => section.id === active);
  const currentIndex = index < 0 ? 0 : index;
  const previous = currentIndex > 0 ? sections[currentIndex - 1] : null;
  const next = currentIndex < sections.length - 1 ? sections[currentIndex + 1] : null;

  return (
    <nav className={styles.guidePager} aria-label="Section pagination">
      {previous ? (
        <a href={`#${previous.id}`} className={styles.pagerLink}>
          <span className={styles.pagerDirection} aria-hidden="true">← Previous</span>
          <strong>{previous.label}</strong>
        </a>
      ) : <span />}
      {next ? (
        <a href={`#${next.id}`} className={`${styles.pagerLink} ${styles.pagerNext}`}>
          <span className={styles.pagerDirection} aria-hidden="true">Next →</span>
          <strong>{next.label}</strong>
        </a>
      ) : (
        <a href="#main-content" className={`${styles.pagerLink} ${styles.pagerNext}`}>
          <span className={styles.pagerDirection} aria-hidden="true">↖</span>
          <strong>Back to top</strong>
        </a>
      )}
    </nav>
  );
}
