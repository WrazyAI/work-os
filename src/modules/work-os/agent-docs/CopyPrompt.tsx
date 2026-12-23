"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ADMIN_AGENT_API_AGENT_PROMPT,
  AGENT_API_AGENT_PROMPT,
  type AgentApiRole,
} from "../agent-api-docs";
import styles from "./ManualDocs.module.css";

const PROMPTS: Record<AgentApiRole, string> = {
  employee: AGENT_API_AGENT_PROMPT,
  admin: ADMIN_AGENT_API_AGENT_PROMPT,
};

const ROLE_LABELS: Record<AgentApiRole, string> = {
  employee: "Employee",
  admin: "Administrator",
};

type PromptState = "idle" | "copied" | "error";

/** The approved Manual Copy prompt interaction. The prompt itself is never
 * rendered or exposed: it exists only in the closure passed to the clipboard. */
export default function CopyPrompt({
  role,
  titleTag = "h3",
  title = "Set up your agent",
  className,
}: {
  role: AgentApiRole;
  titleTag?: "h2" | "h3";
  title?: string;
  className?: string;
}) {
  const [state, setState] = useState<PromptState>("idle");
  const [busy, setBusy] = useState(false);
  const feedbackId = useId();
  const timerRef = useRef<number | null>(null);
  const epochRef = useRef(0);
  const attemptRef = useRef(0);
  const mountedRef = useRef(true);

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      epochRef.current += 1;
      attemptRef.current += 1;
      clearTimer();
    };
  }, []);

  useEffect(() => {
    epochRef.current += 1;
    attemptRef.current += 1;
    clearTimer();
    // A role switch cancels any pending copy and resets the confirmation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState("idle");
    setBusy(false);
  }, [role]);

  async function copyPrompt() {
    if (busy) return;
    const epoch = epochRef.current;
    const attempt = ++attemptRef.current;
    clearTimer();
    setState("idle");
    setBusy(true);
    const prompt = PROMPTS[role];
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(prompt);
      if (!mountedRef.current || epoch !== epochRef.current || attempt !== attemptRef.current) return;
      setState("copied");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current && epoch === epochRef.current && attempt === attemptRef.current) {
          setState("idle");
        }
      }, 4000);
    } catch {
      if (!mountedRef.current || epoch !== epochRef.current || attempt !== attemptRef.current) return;
      setState("error");
    } finally {
      if (mountedRef.current && epoch === epochRef.current && attempt === attemptRef.current) {
        setBusy(false);
      }
    }
  }

  const Heading = titleTag;
  const feedback = state === "copied"
    ? `${ROLE_LABELS[role]} prompt copied. Paste it into your agent’s chat.`
    : state === "error"
      ? "Clipboard access was blocked. Enable clipboard access for this page, then try again."
      : "Paste the prompt into your agent’s chat.";

  return (
    <section className={`${styles.handoff} ${className ?? ""}`} aria-label="Agent setup">
      <div className={styles.handoffCopy}>
        <Heading className={styles.handoffTitle}>{title}</Heading>
        <p
          id={feedbackId}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={`${styles.handoffFeedback} ${state === "error" ? styles.handoffError : ""}`}
        >
          {feedback}
        </p>
      </div>
      <button
        type="button"
        className={styles.promptButton}
        onClick={() => void copyPrompt()}
        disabled={busy}
        aria-describedby={feedbackId}
        aria-label={state === "copied" ? "Copy prompt again" : "Copy prompt"}
        data-prompt-state={state}
      >
        {busy ? "Copying…" : state === "copied" ? "✓ Copied" : "Copy prompt"}
      </button>
    </section>
  );
}
