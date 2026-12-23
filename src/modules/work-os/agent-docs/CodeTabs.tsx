"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { AgentApiPreparedQuickstart } from "../agent-api-reference-types";
import CopyButton from "./CopyButton";
import styles from "./ManualDocs.module.css";

export default function CodeTabs({
  quickstart,
  className,
  resetKey,
}: {
  quickstart: AgentApiPreparedQuickstart;
  className?: string;
  resetKey?: string;
}) {
  const { samples, endpoint } = quickstart;
  const [activeId, setActiveId] = useState(samples[0]?.id ?? "");
  const baseId = useId().replace(/:/g, "");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIndex = Math.max(0, samples.findIndex((sample) => sample.id === activeId));
  const activeSample = samples[activeIndex] ?? samples[0];

  function choose(index: number) {
    const next = samples[(index + samples.length) % samples.length];
    if (!next) return;
    setActiveId(next.id);
    tabRefs.current[(index + samples.length) % samples.length]?.focus();
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      choose(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      choose(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      choose(0);
    } else if (event.key === "End") {
      event.preventDefault();
      choose(samples.length - 1);
    }
  }

  if (!activeSample) return null;

  return (
    <div className={`${styles.terminal} ${className ?? ""}`}>
      <div className={styles.terminalBar}>
        <div className={styles.tabs} role="tablist" aria-label="Quickstart example format">
          {samples.map((sample, index) => {
            const selected = sample.id === activeSample.id;
            return (
              <button
                key={sample.id}
                ref={(node) => { tabRefs.current[index] = node; }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${sample.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${sample.id}`}
                tabIndex={selected ? 0 : -1}
                className={styles.tab}
                onClick={() => setActiveId(sample.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {sample.label}
              </button>
            );
          })}
        </div>
        <CopyButton
          key={resetKey ? `${resetKey}-${activeSample.id}` : activeSample.id}
          text={activeSample.text}
          label={`Copy ${activeSample.label} example`}
          idleLabel="Copy"
          copiedLabel="Copied"
          errorLabel="Copy failed"
          variant="terminal"
          resetMs={2000}
        />
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel-${activeSample.id}`}
        aria-labelledby={`${baseId}-tab-${activeSample.id}`}
      >
        <pre className={styles.terminalPre} tabIndex={0} aria-label={`${activeSample.label} example`}>
          <code dangerouslySetInnerHTML={{ __html: activeSample.html }} />
        </pre>
      </div>
      <div className={styles.terminalFoot}>
        <span>
          <b>{endpoint.method}</b> <span>{endpoint.path}</span>
        </span>
        <span className={styles.terminalHint}>{activeSample.hint}</span>
      </div>
    </div>
  );
}
