import { useEffect, useRef, useState } from "react";
import { Check, Play, Square } from "lucide-react";
import { RECAP_VOICE_OPTIONS } from "./recapSpeech";

/** Loudness measured from each shipped clip in /public/voices, 23 even slices
 * scaled to the loudest, so the print on a card is that voice. */
const WAVEFORMS: Record<string, readonly number[]> = {
  Kore: [92, 100, 96, 91, 36, 59, 93, 73, 68, 88, 72, 90, 90, 52, 9, 69, 91, 80, 9, 94, 81, 73, 22],
  Charon: [93, 92, 87, 58, 42, 32, 73, 86, 52, 59, 100, 55, 71, 82, 41, 9, 61, 82, 76, 9, 96, 76, 34],
  Leda: [92, 96, 97, 82, 27, 63, 67, 50, 43, 69, 90, 65, 78, 53, 35, 48, 85, 71, 9, 100, 66, 50, 17],
  Iapetus: [81, 100, 84, 72, 20, 42, 64, 67, 68, 90, 67, 58, 66, 61, 9, 64, 71, 54, 9, 80, 48, 61, 16],
};

/**
 * How Otto reads to you.
 *
 * Four printed cards, one per shipped voice, each with its own clip —
 * auditioned here rather than described, because a voice is the one setting
 * that cannot be read about. The employee only ever sees our names for them
 * ("Warm", "Calm"), never the provider's. Playing a sample never selects it;
 * the choice is remembered on the device and the next read uses it.
 */
export function VoicePicker({ value, onChange, disabled = false }: {
  value: string;
  onChange: (voice: string) => void;
  disabled?: boolean;
}) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const stop = () => {
    audio.current?.pause();
    audio.current = null;
  };

  // Leaving the page, or the app window, never leaves a voice talking.
  useEffect(() => {
    const onHidden = () => { if (document.hidden) { stop(); setPlaying(null); } };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      stop();
    };
  }, []);

  const toggleSample = (id: string, sample: string) => {
    stop();
    setFailed(null);
    if (playing === id) {
      setPlaying(null);
      return;
    }
    const element = new Audio(sample);
    audio.current = element;
    setPlaying(id);
    // A replaced clip settles late; only the current one may change the state.
    const settle = (error: boolean) => {
      if (audio.current !== element) return;
      audio.current = null;
      setPlaying(null);
      if (error) setFailed(id);
    };
    element.addEventListener("ended", () => settle(false));
    void element.play().catch(() => settle(true));
  };

  return <>
    <ul className="voice-picker">
      {RECAP_VOICE_OPTIONS.map((option) => {
        const selected = option.id === value;
        const isPlaying = playing === option.id;
        return <li key={option.id} className={`voice-picker-row${selected ? " is-selected" : ""}`} data-voice={option.id} data-playing={isPlaying || undefined}>
          <button
            type="button"
            className="voice-picker-play"
            aria-label={isPlaying ? `Stop the ${option.label} sample` : `Play the ${option.label} sample`}
            title={isPlaying ? "Stop sample" : "Play sample"}
            onClick={() => toggleSample(option.id, option.sample)}
          >{isPlaying ? <Square size={15} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</button>
          <span className="voice-picker-wave" aria-hidden="true">
            {(WAVEFORMS[option.id] ?? []).map((level, index) => <i key={index} style={{ height: `${level}%` }} />)}
          </span>
          <button
            type="button"
            className="voice-picker-choose"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(option.id)}
          >
            <strong>{option.label}{selected ? <Check size={15} aria-hidden="true" /> : null}</strong>
            <small>{selected ? "Otto reads to you like this" : "Hear it, then choose it"}</small>
          </button>
        </li>;
      })}
    </ul>
    <p className="voice-picker-error" role="status">{failed ? "That sample could not play. Check this device's sound output, then try again." : ""}</p>
  </>;
}
