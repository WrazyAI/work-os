import { useEffect, useRef, useState } from "react";
import { ListFilter } from "lucide-react";

/** One filter state for a recap stream: the floating window lifts it into its
 * header, the in-app stream owns it beside the stream title. */
export type RecapFilterState = {
  unapprovedOnly: boolean;
  toast: string | null;
  toggle: () => void;
};

export function useRecapFilter(): RecapFilterState {
  const [unapprovedOnly, setUnapprovedOnly] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const activeRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);
  const toggle = () => {
    activeRef.current = !activeRef.current;
    const next = activeRef.current;
    setUnapprovedOnly(next);
    setToast(next ? "Showing only unapproved recaps" : "Showing all recaps");
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToast(null), 2600);
  };
  return { unapprovedOnly, toast, toggle };
}

export function RecapFilterButton({ state, className = "" }: {
  state: Pick<RecapFilterState, "unapprovedOnly" | "toggle">;
  className?: string;
}) {
  const label = state.unapprovedOnly ? "Show all recaps" : "Show only unapproved recaps";
  return (
    <button
      type="button"
      className={`recap-filter-button${state.unapprovedOnly ? " is-active" : ""}${className ? ` ${className}` : ""}`}
      aria-pressed={state.unapprovedOnly}
      aria-label={label}
      title={label}
      onClick={state.toggle}
    >
      <ListFilter size={14} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}

export function RecapFilterToast({ message }: { message: string | null }) {
  if (!message) return null;
  return <span className="recap-filter-toast" role="status" aria-live="polite">{message}</span>;
}
