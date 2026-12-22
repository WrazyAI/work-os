"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./ManualDocs.module.css";

type CopyState = "idle" | "copied" | "error";

export default function CopyButton({
  text,
  getText,
  label,
  idleLabel = "Copy",
  copiedLabel = "✓ Copied",
  errorLabel = "Copy failed",
  variant = "default",
  className,
  resetMs = 2400,
  errorResetMs = 5000,
  successAnnouncement,
  failureAnnouncement = "Clipboard access was blocked. Enable clipboard access for this page and try again.",
}: {
  text?: string;
  getText?: () => string;
  label: string;
  idleLabel?: string;
  copiedLabel?: string;
  errorLabel?: string;
  variant?: "default" | "terminal" | "link";
  className?: string;
  resetMs?: number;
  errorResetMs?: number;
  successAnnouncement?: string;
  failureAnnouncement?: string;
}) {
  const [state, setState] = useState<CopyState>("idle");
  const [busy, setBusy] = useState(false);
  const statusId = useId();
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const attemptRef = useRef(0);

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
      attemptRef.current += 1;
      clearTimer();
    };
  }, []);

  useEffect(() => {
    attemptRef.current += 1;
    clearTimer();
    // Reset the confirmation when the copied value changes (for example on a tab switch).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState("idle");
    setBusy(false);
  }, [text]);

  async function copy() {
    if (busy) return;
    const attempt = ++attemptRef.current;
    clearTimer();
    // Start each attempt from idle so a repeated copy produces a fresh live-region receipt.
    setState("idle");
    setBusy(true);
    const value = getText ? getText() : (text ?? "");
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(value);
      if (!mountedRef.current || attempt !== attemptRef.current) return;
      setState("copied");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current && attempt === attemptRef.current) setState("idle");
      }, resetMs);
    } catch {
      if (!mountedRef.current || attempt !== attemptRef.current) return;
      setState("error");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current && attempt === attemptRef.current) setState("idle");
      }, errorResetMs);
    } finally {
      if (mountedRef.current && attempt === attemptRef.current) setBusy(false);
    }
  }

  const variantClass =
    variant === "terminal" ? styles.copyTerminal : variant === "link" ? styles.copyLink : styles.copyDefault;
  const failureVisible = state === "error";

  return (
    <span className={`${styles.copyWrap} ${variant === "link" ? styles.copyWrapLink : ""} ${className ?? ""}`}>
      <button
        type="button"
        className={`${styles.copyButton} ${variantClass}`}
        onClick={() => void copy()}
        disabled={busy}
        aria-label={label}
        aria-describedby={statusId}
        data-copy-state={state}
      >
        {busy ? "Copying…" : state === "copied" ? copiedLabel : state === "error" ? errorLabel : idleLabel}
      </button>
      <span
        id={statusId}
        role="status"
        aria-live="polite"
        className={failureVisible ? `${styles.copyFailure} ${variant === "terminal" ? styles.copyFailureTerminal : ""}` : styles.srOnly}
      >
        {state === "copied"
          ? (successAnnouncement ?? `${label.replace(/^Copy\s+/i, "") || "Text"} copied to the clipboard.`)
          : state === "error"
            ? failureAnnouncement
            : ""}
      </span>
    </span>
  );
}
