import { describe, expect, it, vi } from "vitest";
import {
  createSoundFeedbackPreferenceController,
  createSoundFeedbackPreferenceWriter,
  createSoundFeedbackService,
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

function deferred() {
  let resolve!: () => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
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
    const updates: boolean[] = [];
    const save = vi.fn().mockRejectedValue(new Error("Stronghold unavailable"));
    const writer = createSoundFeedbackPreferenceWriter(false, (value) => { enabled = value; updates.push(value); }, save);

    const result = await writer.set(true);

    expect(result).toEqual({ saved: false, value: false, superseded: false });
    expect(enabled).toBe(false);
    expect(updates).toEqual([true, false]);
    expect(save).toHaveBeenCalledOnce();
  });

  it("keeps a saved preference enabled", async () => {
    let enabled = false;
    const writer = createSoundFeedbackPreferenceWriter(false, (value) => { enabled = value; }, async () => undefined);
    const result = await writer.set(true);
    expect(result).toEqual({ saved: true, value: true, superseded: false });
    expect(enabled).toBe(true);
  });

  it("serializes rapid toggles and ignores a superseded failure", async () => {
    const updates: boolean[] = [];
    let enabled = false;
    const gates = [deferred(), deferred()];
    const saves: boolean[] = [];
    const writer = createSoundFeedbackPreferenceWriter(
      false,
      (value) => { enabled = value; updates.push(value); },
      (value) => { saves.push(value); return gates[saves.length - 1]!.promise; },
    );

    const first = writer.set(true);
    const second = writer.set(false);
    expect(updates).toEqual([true, false]);
    expect(saves).toEqual([true]);

    gates[0]!.reject(new Error("Stronghold unavailable"));
    expect((await first).superseded).toBe(true);
    expect(updates).toEqual([true, false]);
    expect(enabled).toBe(false);
    expect(saves).toEqual([true, false]);

    gates[1]!.resolve();
    expect(await second).toEqual({ saved: true, value: false, superseded: false });
    expect(enabled).toBe(false);
    expect(updates).toEqual([true, false]);
  });

  it("rolls a failed latest toggle back to the last value that saved", async () => {
    const updates: boolean[] = [];
    const gates = [deferred(), deferred()];
    const saves: boolean[] = [];
    const writer = createSoundFeedbackPreferenceWriter(
      false,
      (value) => { updates.push(value); },
      (value) => { saves.push(value); return gates[saves.length - 1]!.promise; },
    );

    const first = writer.set(true);
    const second = writer.set(false);
    gates[0]!.resolve();
    expect((await first).superseded).toBe(true);
    expect(saves).toEqual([true, false]);

    gates[1]!.reject(new Error("Stronghold unavailable"));
    expect(await second).toEqual({ saved: false, value: true, superseded: false });
    expect(updates).toEqual([true, false, true]);
  });

  it("broadcasts the rolled-back confirmed value when a superseded save succeeds and the latest fails", async () => {
    const updates: boolean[] = [];
    const broadcasts: boolean[] = [];
    const saved: boolean[] = [];
    const failures: number[] = [];
    const gates = [deferred(), deferred()];
    const saves: boolean[] = [];
    const controller = createSoundFeedbackPreferenceController({
      initial: false,
      update: (value) => { updates.push(value); },
      save: (value) => { saves.push(value); return gates[saves.length - 1]!.promise; },
      broadcast: (value) => { broadcasts.push(value); },
      onSaved: (value) => { saved.push(value); },
      onFailed: () => { failures.push(1); },
    });

    const first = controller.toggle(true);
    const second = controller.toggle(false);
    expect(updates).toEqual([true, false]);
    expect(saves).toEqual([true]);

    gates[0]!.resolve();
    await first;
    expect(broadcasts).toEqual([]);
    expect(saved).toEqual([]);
    expect(failures).toEqual([]);
    expect(saves).toEqual([true, false]);

    gates[1]!.reject(new Error("Stronghold unavailable"));
    await second;
    expect(updates).toEqual([true, false, true]);
    expect(failures).toEqual([1]);
    expect(saved).toEqual([]);
    expect(broadcasts).toEqual([true]);
  });

  it("broadcasts only changed confirmed values", async () => {
    const updates: boolean[] = [];
    const broadcasts: boolean[] = [];
    const saved: boolean[] = [];
    const failures: number[] = [];
    const gates = [deferred(), deferred()];
    const saves: boolean[] = [];
    const controller = createSoundFeedbackPreferenceController({
      initial: false,
      update: (value) => { updates.push(value); },
      save: (value) => { saves.push(value); return gates[saves.length - 1]!.promise; },
      broadcast: (value) => { broadcasts.push(value); },
      onSaved: (value) => { saved.push(value); },
      onFailed: () => { failures.push(1); },
    });

    const first = controller.toggle(true);
    gates[0]!.resolve();
    await first;
    expect(broadcasts).toEqual([true]);
    expect(saved).toEqual([true]);

    const second = controller.toggle(false);
    gates[1]!.reject(new Error("Stronghold unavailable"));
    await second;
    expect(updates).toEqual([true, false, true]);
    expect(broadcasts).toEqual([true]);
    expect(saved).toEqual([true]);
    expect(failures).toEqual([1]);
  });

  it("defaults the preference off when no native settings store is present", async () => {
    expect((await secureState.settings()).soundFeedbackEnabled).toBe(false);
  });
});
