"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ManualDocs.module.css";

export default function HeadingLink({ id, title }: { id: string; title: string }) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const attemptRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      attemptRef.current += 1;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function copyLink() {
    const attempt = ++attemptRef.current;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const target = new URL(window.location.href);
    target.hash = id;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(target.toString());
      if (!mountedRef.current || attempt !== attemptRef.current) return;
      setState("copied");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current && attempt === attemptRef.current) setState("idle");
      }, 2200);
    } catch {
      if (!mountedRef.current || attempt !== attemptRef.current) return;
      setState("error");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current && attempt === attemptRef.current) setState("idle");
      }, 4000);
    }
  }

  return (
    <>
      <a
        href={`#${id}`}
        className={styles.headingLink}
        aria-label={`Copy link to ${title}`}
        onClick={() => void copyLink()}
      >
        <span aria-hidden="true">#</span>
      </a>
      <span
        role="status"
        aria-live="polite"
        className={state === "idle" ? styles.srOnly : styles.headingLinkStatus}
      >
        {state === "copied" ? "Link copied" : state === "error" ? "Copy failed" : ""}
      </span>
    </>
  );
}
