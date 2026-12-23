import type { ReactNode } from "react";
import HeadingLink from "./HeadingLink";
import styles from "./ManualDocs.module.css";

export default function GuideSection({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} data-guide-section={id} className={styles.guideSection} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.sectionHeading}>
        {title}
        <HeadingLink id={`${id}-title`} title={title} />
      </h2>
      {lead ? <p className={styles.sectionLead}>{lead}</p> : null}
      {children}
    </section>
  );
}

export function Callout({
  title,
  tone = "note",
  children,
}: {
  title?: string;
  tone?: "note" | "warn";
  children: ReactNode;
}) {
  return (
    <aside className={`${styles.callout} ${tone === "warn" ? styles.calloutWarn : ""}`}>
      {title ? <p className={styles.calloutTitle}>{title}</p> : null}
      <div className={styles.calloutBody}>{children}</div>
    </aside>
  );
}
