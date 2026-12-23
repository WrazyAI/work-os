"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import { checksumsHref, downloadGuide, publishedChecksum, type DownloadChannel, type DownloadGuidePlatform } from "./download-guides";
import { useGuideChannel } from "./guide-channel";
import styles from "./download-guide.module.css";

type Result =
  | { kind: "idle" }
  | { kind: "checking"; name: string }
  | { kind: "match"; name: string }
  | { kind: "different"; name: string }
  | { kind: "unavailable"; reason: string };

/** Installers are around 30 MB. Anything far larger is a different file, and
 * reading it would only stall the browser. */
const LARGEST_INSTALLER = 300_000_000;

/** A stalled connection ends the check, so the visitor can try again. */
const CHECKSUMS_WAIT_MS = 20_000;

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function ChannelChecksumsLink({ platform, defaultHref }: { platform: DownloadGuidePlatform; defaultHref: string }) {
  const channel = useGuideChannel();
  return <a href={channel === "nightly" ? checksumsHref(platform, "nightly") : defaultHref}>published checksums</a>;
}

/** The command for the exact file this channel downloads. */
export function ChannelFileVerification({ platform }: { platform: DownloadGuidePlatform }) {
  const channel = useGuideChannel();
  // The note belongs to one command, so changing channel clears it.
  const [copied, setCopied] = useState({ command: "", note: "" });
  const guide = downloadGuide(platform, channel);
  if (!guide) return null;

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied({ command, note: "Copied" });
    } catch {
      setCopied({ command, note: "Select the command to copy it" });
    }
  }

  return (
    <div className={styles.command}>
      <code>{guide.checksumCommand}</code>
      <button type="button" onClick={() => copy(guide.checksumCommand)}>Copy command</button>
      <span role="status">{copied.command === guide.checksumCommand ? copied.note : ""}</span>
    </div>
  );
}

/** Compares a downloaded installer with the published SHA-256 on the visitor's
 * own computer. The file is read by the browser and never uploaded. */
export default function FileCheck({ platform }: { platform: DownloadGuidePlatform }) {
  const channel = useGuideChannel();
  // A verdict belongs to one channel's file, so changing channel starts over.
  return <ChannelFileCheck key={`${platform}-${channel}`} platform={platform} channel={channel} />;
}

function ChannelFileCheck({ platform, channel }: { platform: DownloadGuidePlatform; channel: DownloadChannel }) {
  const run = useRef(0);
  const describedBy = useId();
  const [result, setResult] = useState<Result>({ kind: "idle" });
  const [over, setOver] = useState(false);
  const extension = platform === "windows" ? ".exe" : ".dmg";
  const guide = downloadGuide(platform, channel);
  if (!guide) return null;
  const { fileName } = guide;

  async function check(file: File) {
    const id = ++run.current;
    const settle = (next: Result) => { if (id === run.current) setResult(next); };
    if (!file.name.toLowerCase().endsWith(extension) || file.size > LARGEST_INSTALLER) {
      settle({ kind: "unavailable", reason: `That isn’t a Work OS installer. Choose the ${extension} file from your Downloads folder.` });
      return;
    }
    if (!globalThis.crypto?.subtle) {
      settle({ kind: "unavailable", reason: "This browser can’t check files. Use the command below instead." });
      return;
    }
    settle({ kind: "checking", name: file.name });
    try {
      const [sums, bytes] = await Promise.all([
        fetch(checksumsHref(platform, channel), { cache: "no-store", signal: AbortSignal.timeout(CHECKSUMS_WAIT_MS) }).then((response) => {
          if (!response.ok) throw new Error("checksums unavailable");
          return response.text();
        }),
        file.arrayBuffer(),
      ]);
      const expected = publishedChecksum(sums, fileName);
      if (!expected) throw new Error("checksum missing");
      const actual = hex(await crypto.subtle.digest("SHA-256", bytes));
      settle({ kind: actual === expected ? "match" : "different", name: file.name });
    } catch {
      settle({ kind: "unavailable", reason: "The check couldn’t finish, so the file is still unverified. Try again, or use the command below." });
    }
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) void check(file);
  }

  return (
    <div
      className={styles.check}
      data-result={result.kind}
      data-over={over ? "true" : undefined}
      onDragOver={(event) => { event.preventDefault(); setOver(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false); }}
      onDrop={drop}
    >
      <div>
        <h3>Is it the real file?</h3>
        <p id={describedBy}>Choose the {extension} you just downloaded, or drop it here. Your browser compares it with the published checksum. The file stays on your computer.</p>
      </div>
      <label className={styles.choose} data-busy={result.kind === "checking" ? "true" : undefined}>
        <input
          type="file"
          accept={extension}
          disabled={result.kind === "checking"}
          aria-describedby={describedBy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void check(file);
          }}
        />
        {result.kind === "checking" ? "Checking…" : result.kind === "idle" ? "Check my file" : "Check another file"}
      </label>
      <div className={styles.verdict} role="status">
        {result.kind === "checking" ? <p>Checking {result.name}</p> : null}
        {result.kind === "match" ? (
          <p><strong>It matches.</strong> {result.name} is the published installer. If your antivirus still reports malware, stop and ask your IT admin.</p>
        ) : null}
        {result.kind === "different" ? (
          <p><strong>It doesn’t match. Don’t open it.</strong> It may be an older download. Download it again and check the new file. If that differs too, ask your IT admin.</p>
        ) : null}
        {result.kind === "unavailable" ? <p>{result.reason}</p> : null}
      </div>
    </div>
  );
}
