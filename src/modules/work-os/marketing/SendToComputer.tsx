"use client";

import { useState } from "react";
import { WORK_OS_PUBLIC_ORIGIN } from "./site";
import styles from "./downloads.module.css";

const ADDRESS = `${WORK_OS_PUBLIC_ORIGIN}/downloads`;

/** Shown on phones and tablets, where Work OS cannot be installed. */
export default function SendToComputer() {
  const [status, setStatus] = useState("");

  async function send() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Get Work OS", url: ADDRESS });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(ADDRESS);
      setStatus("Link copied. Paste it somewhere you can open on your computer.");
    } catch {
      setStatus(`Open ${ADDRESS.replace("https://", "")} on your computer.`);
    }
  }

  return (
    <aside className={styles.handheld} aria-label="Installing from a phone or tablet">
      <p><strong>Work OS runs on a computer.</strong> Send this page to yourself and open it there.</p>
      <button type="button" onClick={send}>Send the link</button>
      <p className={styles.handheldStatus} role="status">{status}</p>
    </aside>
  );
}
