import { useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { ChatTab } from "./core";

/** Peer-view tabs: switch views in the same context, never mutate (§9.2).
 *  Keyboard: ←/→ wrap, Home/End jump. */
export function ChatTabs({
  tabs,
  active,
  onSelect,
  ariaLabel,
}: {
  tabs: ChatTab[];
  active: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
}) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const move = (event: ReactKeyboardEvent, index: number) => {
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    onSelect(tabs[next].id);
    buttonRefs.current[next]?.focus();
  };
  return (
    <div className="chat-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab, index) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(event) => move(event, index)}
            className="chat-tab"
          >
            {tab.label}
            {typeof tab.count === "number" && tab.count > 0 && (
              <span
                className="chat-tab-count"
                aria-label={`${tab.count} open`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
