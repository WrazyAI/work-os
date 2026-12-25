import type { KeyboardEvent, ReactNode } from "react";
import { Check } from "lucide-react";
import "./ui/look.css";

/** A small set of exclusive choices: a segmented radio group.
 * The selected option owns the tab stop, arrow keys move and select, and the
 * visual state mirrors `aria-checked`. Shared by Settings and the preview. */
export function SettingsChoice<T extends string>({ label, value, options, onChange, disabled = false }: {
  label: string;
  value: T;
  /** `accessibleLabel` keeps a short visual label while the screen-reader
   * name still states the full consequence. An option with a `preview` prints
   * as a card that shows the result above its name. */
  options: { value: T; label: string; accessibleLabel?: string; preview?: ReactNode; icon?: ReactNode }[];
  onChange: (value: T) => void;
  /** Freeze the choice while its owner is saving. Existing callers omit it. */
  disabled?: boolean;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!forward && !backward) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + (forward ? 1 : options.length - 1)) % options.length];
    if (!next) return;
    onChange(next.value);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  }

  const cards = options.some((option) => option.preview);
  return (
    <div className={cards ? "settings-choice is-cards" : "ui-switch"} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          data-value={option.value}
          aria-label={option.accessibleLabel}
          aria-checked={value === option.value}
          disabled={disabled}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={onKeyDown}
        >
          {option.preview ? <>
            <span className="settings-choice-preview" aria-hidden="true">{option.preview}</span>
            <span className="settings-choice-name">{option.icon}{option.label}{value === option.value ? <Check aria-hidden="true" /> : null}</span>
          </> : option.label}
        </button>
      ))}
    </div>
  );
}
