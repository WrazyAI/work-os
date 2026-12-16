import { useEffect, useMemo } from "react";

export type SoundFeedbackCue = "success" | "reply";

type AudioContextFactory = () => AudioContext | null;
type SoundFeedbackOptions = {
  createAudioContext?: AudioContextFactory;
  isVisible?: () => boolean;
};
type RecordedOutcome = {
  recorded: number;
  queued: number;
  processing: number;
  failed: unknown[];
};
type ResultStatus = { status: string };

const MAX_REMEMBERED_EVENTS = 128;
const CUES: Record<SoundFeedbackCue, Array<{ frequency: number; offset: number; duration: number }>> = {
  success: [
    { frequency: 659.25, offset: 0, duration: 0.16 },
    { frequency: 783.99, offset: 0.11, duration: 0.19 },
  ],
  reply: [{ frequency: 587.33, offset: 0, duration: 0.18 }],
};

function createBrowserAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Context = window.AudioContext
    ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  try { return new Context(); } catch { return null; }
}

/** One device-local sound engine per Companion webview. It never creates audio
 * until a user gesture, queues nothing while suspended, and emits no OS sounds. */
export function createSoundFeedbackService(options: SoundFeedbackOptions = {}) {
  const createAudioContext = options.createAudioContext ?? createBrowserAudioContext;
  const isVisible = options.isVisible ?? (() => typeof document === "undefined" || document.visibilityState === "visible");
  let context: AudioContext | null = null;
  let enabled = false;
  let disposed = false;
  let previewCount = 0;
  const seenEvents = new Set<string>();
  const activeSources = new Set<{ oscillator: OscillatorNode; gain: GainNode }>();

  function rememberEvent(eventId: string) {
    seenEvents.add(eventId);
    if (seenEvents.size > MAX_REMEMBERED_EVENTS) {
      const oldest = seenEvents.values().next().value;
      if (oldest) seenEvents.delete(oldest);
    }
  }

  function stopSources() {
    for (const { oscillator, gain } of activeSources) {
      try { oscillator.stop(); } catch { /* already ended */ }
      try { oscillator.disconnect(); gain.disconnect(); } catch { /* already disconnected */ }
    }
    activeSources.clear();
  }

  async function unlockFromGesture() {
    if (!enabled || disposed) return false;
    if (!context) context = createAudioContext();
    if (!context) return false;
    try {
      if (context.state === "suspended") await context.resume();
      return context.state === "running";
    } catch {
      return false;
    }
  }

  function play(cue: SoundFeedbackCue, eventId: string) {
    if (!enabled || disposed || seenEvents.has(eventId)) return false;
    rememberEvent(eventId);
    if (!isVisible() || !context || context.state !== "running") return false;

    try {
      const start = context.currentTime;
      for (const note of CUES[cue]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const noteStart = start + note.offset;
        const noteEnd = noteStart + note.duration;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(note.frequency, noteStart);
        gain.gain.setValueAtTime(0.0001, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.022, noteStart + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
        oscillator.connect(gain);
        gain.connect(context.destination);
        const source = { oscillator, gain };
        oscillator.onended = () => {
          activeSources.delete(source);
          try { oscillator.disconnect(); gain.disconnect(); } catch { /* already disconnected */ }
        };
        activeSources.add(source);
        oscillator.start(noteStart);
        oscillator.stop(noteEnd + 0.01);
      }
      return true;
    } catch {
      stopSources();
      return false;
    }
  }

  async function preview() {
    if (!enabled || !(await unlockFromGesture())) return false;
    previewCount += 1;
    return play("success", `preview:${previewCount}`);
  }

  function setEnabled(value: boolean) {
    enabled = value;
    if (!value) {
      stopSources();
      try { if (context?.state === "running") void context.suspend().catch(() => undefined); } catch { /* audio is best effort */ }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopSources();
    const current = context;
    context = null;
    try { if (current && current.state !== "closed") void current.close().catch(() => undefined); } catch { /* audio is best effort */ }
    seenEvents.clear();
  }

  return { setEnabled, unlockFromGesture, play, preview, dispose };
}

let sharedService: ReturnType<typeof createSoundFeedbackService> | null = null;

function getSharedService() {
  return sharedService ??= createSoundFeedbackService();
}

/** Keep each window's sound preference current and unlock only on direct user input. */
export function useSoundFeedback(enabled: boolean) {
  const service = useMemo(getSharedService, []);
  useEffect(() => { service.setEnabled(enabled); }, [enabled, service]);
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const unlock = () => { void service.unlockFromGesture(); };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [enabled, service]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const dispose = (event: PageTransitionEvent) => { if (!event.persisted) service.dispose(); };
    window.addEventListener("pagehide", dispose);
    return () => window.removeEventListener("pagehide", dispose);
  }, [service]);
  return service;
}

export function shouldPlayTaskCreationCue(result: { task?: unknown; providerStatus?: unknown; queued?: boolean }) {
  return result.queued !== true && !!result.task
    && (result.providerStatus === "work_os_confirmed" || result.providerStatus === "nifty_confirmed");
}

export function shouldPlayRecordedOutcomeCue(outcome: RecordedOutcome, relatedResults: ResultStatus[] = []) {
  return outcome.recorded > 0
    && outcome.queued === 0
    && outcome.processing === 0
    && outcome.failed.length === 0
    && !relatedResults.some((result) => result.status === "failed" || result.status === "queued" || result.status === "processing");
}

export type SoundPreferenceResult = {
  saved: boolean;
  value: boolean;
  superseded: boolean;
};

/** Serialize preference saves so rapid toggles cannot apply out of order.
 * `update` runs immediately for each requested value; a failed save rolls back
 * only when no newer toggle superseded it, and always to the last confirmed
 * value rather than a stale optimistic one. */
export function createSoundFeedbackPreferenceWriter(
  initial: boolean,
  update: (value: boolean) => void,
  save: (value: boolean) => Promise<void>,
) {
  let confirmed = initial;
  let desired = initial;
  let revision = 0;
  let settledRevision = 0;
  let running = false;
  let waiters: Array<{ revision: number; resolve: (result: SoundPreferenceResult) => void }> = [];

  function settle(targetRevision: number, result: SoundPreferenceResult) {
    const remaining: typeof waiters = [];
    for (const waiter of waiters) {
      if (waiter.revision <= targetRevision) {
        waiter.resolve({ ...result, superseded: waiter.revision < targetRevision || result.superseded });
      } else remaining.push(waiter);
    }
    waiters = remaining;
  }

  async function drain() {
    try {
      while (settledRevision < revision) {
        const targetRevision = revision;
        const value = desired;
        settledRevision = targetRevision;
        let saved = true;
        try {
          await save(value);
          confirmed = value;
        } catch {
          saved = false;
        }
        const latest = revision === targetRevision;
        if (!saved && latest) {
          desired = confirmed;
          update(confirmed);
        }
        settle(targetRevision, { saved, value: saved ? value : confirmed, superseded: !latest });
      }
    } finally {
      running = false;
      if (settledRevision < revision) {
        running = true;
        void drain();
      }
    }
  }

  function set(next: boolean) {
    revision += 1;
    const myRevision = revision;
    desired = next;
    update(next);
    const result = new Promise<SoundPreferenceResult>((resolve) => {
      waiters.push({ revision: myRevision, resolve });
    });
    if (!running) {
      running = true;
      void drain();
    }
    return result;
  }

  /** Adopt a stored value while no toggle is in flight. */
  function sync(value: boolean) {
    if (running) return false;
    confirmed = value;
    desired = value;
    update(value);
    return true;
  }

  return { set, sync };
}

export type SoundFeedbackPreferenceControllerOptions = {
  initial: boolean;
  update: (value: boolean) => void;
  save: (value: boolean) => Promise<void>;
  broadcast: (value: boolean) => void;
  onSaved?: (value: boolean) => void;
  onFailed?: () => void;
};

/** Coordinate the visible preference, serialized saves, and cross-window
 * broadcasts. Superseded requests stay silent; the latest request announces
 * the confirmed value once, including the confirmed value restored on rollback. */
export function createSoundFeedbackPreferenceController(options: SoundFeedbackPreferenceControllerOptions) {
  const writer = createSoundFeedbackPreferenceWriter(options.initial, options.update, options.save);
  let announced = options.initial;

  function announce(value: boolean) {
    if (announced === value) return;
    announced = value;
    options.broadcast(value);
  }

  async function toggle(next: boolean) {
    const result = await writer.set(next);
    if (result.superseded) return;
    if (!result.saved) {
      options.onFailed?.();
      announce(result.value);
      return;
    }
    announce(result.value);
    options.onSaved?.(result.value);
  }

  function sync(value: boolean) {
    if (!writer.sync(value)) return;
    announced = value;
  }

  return { toggle, sync };
}
