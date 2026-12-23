import { useEffect, useState } from "react";
import { StopScreen } from "../../StopScreen";

export function LoadingScreen({ failed, retry, note, stage, onReset, onDebug, onOffline }: {
  failed: boolean;
  retry: () => void;
  /** Bounded explanation of what is wrong, replacing the generic hint. */
  note?: string;
  /** What is actually happening right now. Only ever pass what is true. */
  stage?: string;
  /** Starts this device fresh; only offered when nothing else can recover. */
  onReset?: () => void | Promise<void>;
  onDebug: () => void;
  /** Only surfaces that can actually run offline pass this. */
  onOffline?: () => void;
}) {
  // A destructive recovery is armed on the first click and only runs on the
  // second, so a stray click on a failure screen can never discard local data.
  const [resetArmed, setResetArmed] = useState(false);
  const [resetting, setResetting] = useState(false);
  useEffect(() => {
    if (!resetArmed) return;
    const timer = setTimeout(() => setResetArmed(false), 8_000);
    return () => clearTimeout(timer);
  }, [resetArmed]);
  // The non-failed launch surface lives in BootHandoff.tsx (Paper Trail); this
  // component is the local-vault recovery path only.
  const hint = onReset
    ? resetArmed
      ? "This deletes this device's saved session and queued updates. Tasks and updates already filed with the server stay, and you'll connect this device again."
      : "Start fresh only if the saved data can't be opened — it replaces this device's local copy."
    : onOffline
      ? "Offline mode uses local fixtures only — nothing reaches the server."
      : "Trying again re-checks this device's saved key.";
  return <StopScreen
    title="Work OS needs another try"
    note={note ?? "Work OS couldn’t open. Try again in a moment."}
    hint={hint}
    actions={<>
      <button type="button" className="stop-primary" onClick={retry} disabled={resetting}>Try again</button>
      {onOffline && <button type="button" onClick={onOffline} disabled={resetting}>Continue offline</button>}
      {onReset && <button
        type="button"
        className={resetArmed ? "stop-danger" : undefined}
        disabled={resetting}
        onClick={async () => {
          if (!resetArmed) { setResetArmed(true); return; }
          setResetting(true);
          try { await onReset(); } finally { setResetting(false); setResetArmed(false); }
        }}
      >{resetting ? "Starting fresh…" : resetArmed ? "Delete local data and start fresh" : "Start fresh on this device"}</button>}
      <button type="button" className="stop-quiet" onClick={onDebug} disabled={resetting}>Diagnostics</button>
    </>}
  />;
}
