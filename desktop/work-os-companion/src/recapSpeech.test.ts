import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_RECAP_VOICE,
  RECAP_VOICE_OPTIONS,
  activeLineIndex,
  lineWeights,
  normalizeRecapVoice,
  prompterScroll,
  recapSpeechFailureCopy,
  type RecapSpeechLine,
} from "./recapSpeech";

const lines = (count: number): RecapSpeechLine[] =>
  Array.from({ length: count }, (_, index) => ({ text: `7:0${index} PM Reviewed item ${index}`, time: `7:0${index} PM` }));

describe("recap voice settings", () => {
  it("names the voices for how Otto talks, and ships a sample for each", () => {
    expect(RECAP_VOICE_OPTIONS.map((option) => option.label)).toEqual(["Warm", "Calm", "Bright", "Deep"]);
    expect(RECAP_VOICE_OPTIONS.map((option) => option.id)).toEqual(["Kore", "Charon", "Leda", "Iapetus"]);
    for (const option of RECAP_VOICE_OPTIONS) {
      const file = option.sample.replace("/voices/", "");
      expect(existsSync(new URL(`../public/voices/${file}`, import.meta.url))).toBe(true);
      // No vendor name ever reaches the screen.
      expect(option.label).not.toMatch(/Kore|Charon|Leda|Iapetus|Gemini|Google/i);
    }
    // The server's whitelist is exactly these ids, in these terms.
    const server = readFileSync(new URL("../../../src/lib/work-os-recap-speech.ts", import.meta.url), "utf8");
    expect(server).toContain(`export const RECAP_VOICES = [${RECAP_VOICE_OPTIONS.map((option) => `"${option.id}"`).join(", ")}] as const;`);
  });

  it("keeps the shipped voices and falls back to the first", () => {
    expect(RECAP_VOICE_OPTIONS.length).toBeGreaterThanOrEqual(3);
    for (const option of RECAP_VOICE_OPTIONS) {
      expect(option.sample.startsWith("/voices/")).toBe(true);
      expect(option.sample.endsWith(".mp3")).toBe(true);
      expect(normalizeRecapVoice(option.id)).toBe(option.id);
    }
    expect(normalizeRecapVoice("Nope")).toBe(DEFAULT_RECAP_VOICE);
    expect(normalizeRecapVoice(undefined)).toBe(DEFAULT_RECAP_VOICE);
    expect(normalizeRecapVoice("  ")).toBe(DEFAULT_RECAP_VOICE);
  });
});

describe("the prompter's clock", () => {
  it("gives every line a share, longer lines a bigger one", () => {
    const weights = lineWeights([{ text: "Short", time: null }, { text: "A much longer line of work", time: null }]);
    expect(weights).toHaveLength(2);
    expect(weights[0]).toBeGreaterThanOrEqual(1);
    expect(weights[1]).toBeGreaterThan(weights[0]);
    expect(lineWeights([])).toEqual([]);
  });

  it("lands on the last line exactly when the audio ends", () => {
    const weights = lineWeights(lines(5));
    expect(activeLineIndex(0, weights)).toBe(0);
    expect(activeLineIndex(1, weights)).toBe(4);
    expect(activeLineIndex(-3, weights)).toBe(0);
    expect(activeLineIndex(Number.NaN, weights)).toBe(0);
    expect(activeLineIndex(1.4, weights)).toBe(4);
    expect(activeLineIndex(0.8, [1])).toBe(0);
  });

  it("never jumps backwards while the audio moves forward", () => {
    const weights = lineWeights(lines(6));
    let previous = -1;
    for (let step = 0; step <= 100; step += 1) {
      const index = activeLineIndex(step / 100, weights);
      expect(index).toBeGreaterThanOrEqual(previous);
      previous = index;
    }
    expect(previous).toBe(5);
  });

  it("travels the whole distance across the lines, weighted like the highlight", () => {
    const weights = lineWeights(lines(4));
    expect(prompterScroll(0, weights)).toBe(0);
    expect(prompterScroll(1, weights)).toBeCloseTo(1, 5);
    let previous = -1;
    for (let step = 0; step <= 100; step += 1) {
      const scroll = prompterScroll(step / 100, weights);
      expect(scroll).toBeGreaterThanOrEqual(previous);
      previous = scroll;
    }
    // A single line has nowhere to travel.
    expect(prompterScroll(0.5, [1])).toBe(0);
    expect(prompterScroll(0.5, [])).toBe(0);
  });
});

describe("failure copy", () => {
  it("says what to do instead of what broke", () => {
    expect(recapSpeechFailureCopy("offline")).toMatch(/still read it below/);
    expect(recapSpeechFailureCopy("unavailable")).toMatch(/Try again/);
    for (const copy of [recapSpeechFailureCopy("offline"), recapSpeechFailureCopy("unavailable")]) {
      expect(copy).not.toMatch(/fal|provider|HTTP|\d{3}/i);
    }
  });
});
