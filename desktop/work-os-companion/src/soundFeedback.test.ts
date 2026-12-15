import { describe, expect, it, vi } from "vitest";
import {
  createSoundFeedbackService,
  persistSoundFeedbackPreference,
  shouldPlayRecordedOutcomeCue,
  shouldPlayTaskCreationCue,
} from "./soundFeedback";
import { secureState } from "./vault";

class FakeAudioParam {
  values: number[] = [];
  setValueAtTime(value: number) { this.values.push(value); }
  exponentialRampToValueAtTime(value: number) { this.values.push(value); }
}

class FakeOscillator {
  type = "sine";
  frequency = new FakeAudioParam();
  onended: (() => void) | null = null;
  starts: number[] = [];
  stops: number[] = [];
  start(at: number) { this.starts.push(at); }
  stop(at = 0) { this.stops.push(at); this.onended?.(); }
  connect() { return this; }
  disconnect() {}
}

class FakeGain {
  gain = new FakeAudioParam();
  connect() { return this; }
  disconnect() {}
}

class FakeAudioContext {
  state: AudioContextState = "suspended";
  currentTime = 12;
  destination = {} as AudioDestinationNode;
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  resume = vi.fn(async () => { this.state = "running"; });
  suspend = vi.fn(async () => { this.state = "suspended"; });
  close = vi.fn(async () => { this.state = "closed"; });
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node as unknown as OscillatorNode; }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node as unknown as GainNode; }
}

describe("Companion sound feedback", () => {
  it("creates audio only after opt-in and a user gesture", async () => {
    const context = new FakeAudioContext();
    const createAudioContext = vi.fn(() => context as unknown as AudioContext);
    const sound = createSoundFeedbackService({ createAudioContext });

    expect(sound.play("reply", "reply-1")).toBe(false);
    expect(createAudioContext).not.toHaveBeenCalled();
    sound.setEnabled(true);
    expect(sound.play("reply", "reply-1")).toBe(false);
    expect(createAudioContext).not.toHaveBeenCalled();

    expect(await sound.unlockFromGesture()).toBe(true);
    expect(createAudioContext).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it("plays a bounded one-shot success cue and deduplicates its event id", async () => {
    const context = new FakeAudioContext();
    const sound = createSoundFeedbackService({ createAudioContext: () => context as unknown as AudioContext });
    sound.setEnabled(true);
    await sound.unlockFromGesture();

    expect(sound.play("success", "task-create-1")).toBe(true);
    expect(sound.play("success", "task-create-1")).toBe(false);
    expect(context.oscillators).toHaveLength(2);
    expect(context.gains).toHaveLength(2);
    expect(context.gains.every((gain) => gain.gain.values.includes(0.022))).toBe(true);
    expect(context.oscillators.every((oscillator) => oscillator.type === "sine" && oscillator.stops.length === 1)).toBe(true);
  });

  it("does not queue playback when audio is suspended, hidden, or disabled", async () => {
    const context = new FakeAudioContext();
    let visible = true;
    const sound = createSoundFeedbackService({
      createAudioContext: () => context as unknown as AudioContext,
      isVisible: () => visible,
    });
    sound.setEnabled(true);
    expect(sound.play("reply", "reply-before-unlock")).toBe(false);
    await sound.unlockFromGesture();

    visible = false;
    expect(sound.play("reply", "reply-hidden")).toBe(false);
    visible = true;
    expect(sound.play("reply", "reply-hidden")).toBe(false);
    context.state = "suspended";
    expect(sound.play("reply", "reply-suspended")).toBe(false);
    context.state = "running";
    expect(sound.play("reply", "reply-suspended")).toBe(false);

    sound.setEnabled(false);
    expect(sound.play("reply", "reply-disabled")).toBe(false);
    expect(context.suspend).toHaveBeenCalled();
    expect(context.oscillators).toHaveLength(0);
  });

  it("silently handles missing or blocked browser audio", async () => {
    const unsupported = createSoundFeedbackService({ createAudioContext: () => null });
    unsupported.setEnabled(true);
    expect(await unsupported.unlockFromGesture()).toBe(false);
    expect(await unsupported.preview()).toBe(false);

    const blockedContext = new FakeAudioContext();
    blockedContext.resume.mockRejectedValueOnce(new Error("autoplay blocked"));
    const blocked = createSoundFeedbackService({ createAudioContext: () => blockedContext as unknown as AudioContext });
    blocked.setEnabled(true);
    expect(await blocked.unlockFromGesture()).toBe(false);
    expect(blocked.play("success", "blocked-1")).toBe(false);
  });

  it("does not play for unconfirmed task creation or incomplete approval outcomes", () => {
    expect(shouldPlayTaskCreationCue({ task: { id: "t1" }, providerStatus: "nifty_confirmed" })).toBe(true);
    expect(shouldPlayTaskCreationCue({ task: { id: "t1" }, providerStatus: "processing" })).toBe(false);
    expect(shouldPlayTaskCreationCue({ task: { id: "t1" }, providerStatus: "nifty_confirmed", queued: true })).toBe(false);
    expect(shouldPlayTaskCreationCue({ providerStatus: "nifty_confirmed" })).toBe(false);

    const recorded = { recorded: 1, queued: 0, processing: 0, failed: [] };
    expect(shouldPlayRecordedOutcomeCue(recorded)).toBe(true);
    expect(shouldPlayRecordedOutcomeCue({ ...recorded, queued: 1 })).toBe(false);
    expect(shouldPlayRecordedOutcomeCue({ ...recorded, processing: 1 })).toBe(false);
    expect(shouldPlayRecordedOutcomeCue({ ...recorded, failed: ["failed"] })).toBe(false);
    expect(shouldPlayRecordedOutcomeCue(recorded, [{ status: "failed" }])).toBe(false);
    expect(shouldPlayRecordedOutcomeCue({ ...recorded, recorded: 0 })).toBe(false);
  });

  it("rolls back the sound preference when saving fails", async () => {
    let enabled = false;
    const update = (value: boolean) => { enabled = value; };
    const save = vi.fn().mockRejectedValue(new Error("Stronghold unavailable"));

    const saved = await persistSoundFeedbackPreference(false, true, save, update);

    expect(saved).toBe(false);
    expect(enabled).toBe(false);
    expect(save).toHaveBeenCalledOnce();
  });

  it("keeps a saved preference enabled", async () => {
    let enabled = false;
    const saved = await persistSoundFeedbackPreference(false, true, async () => undefined, (value) => { enabled = value; });
    expect(saved).toBe(true);
    expect(enabled).toBe(true);
  });

  it("defaults the preference off when no native settings store is present", async () => {
    expect((await secureState.settings()).soundFeedbackEnabled).toBe(false);
  });
});
