"use client";

import CopyButton from "./CopyButton";
import styles from "./ManualDocs.module.css";

export default function CodePanel({
  html,
  text,
  label,
  copyLabel,
  className,
  ariaLabel,
}: {
  html: string;
  text: string;
  label: string;
  copyLabel?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={`${styles.codePanel} ${className ?? ""}`}>
      <div className={styles.codePanelHead}>
        <span className={styles.codePanelLabel}>{label}</span>
        <CopyButton
          text={text}
          label={copyLabel ?? `Copy ${label}`}
          idleLabel="Copy"
          copiedLabel="Copied"
          errorLabel="Copy failed"
          variant="terminal"
          resetMs={2000}
        />
      </div>
      <pre className={styles.codePanelPre} tabIndex={0} aria-label={ariaLabel ?? `${label} example`}>
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </div>
  );
}
