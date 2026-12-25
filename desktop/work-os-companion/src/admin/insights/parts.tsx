import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { PersonPrint } from "../DispatchArt";
import type { Member } from "./model";
import { Button } from "../../ui/Button";

const TINTS = 8;
/** Eight inks, then the same eight with a hatch and with dots: twenty-four
 * people before a pair repeats, and never told apart by colour alone. */
export const swatch = (tint: number) => ({ "data-tint": tint % TINTS, "data-texture": Math.floor(tint / TINTS) % 3 });

export function Face({ member, size }: { member: Pick<Member, "id" | "name">; size?: number }) {
  return <span className="sg-face" style={size ? { width: size } : undefined}><PersonPrint personId={member.id} name={member.name} /></span>;
}

/** A figure that opens the records behind it. Without records, or without a
 * way to open them, it stays plain text. */
/** A detail that could not refresh keeps its last answer, and says so. */
export function StaleNote({ query }: { query: { isError: boolean; refetch: () => unknown } }) {
  return query.isError ? <p className="sg-quiet" role="alert">This couldn’t refresh and may be out of date. <Button kind="quiet" onClick={() => void query.refetch()}>Try again</Button></p> : null;
}

export function SourceLink({ children, label, onOpen, returnKey }: { children: ReactNode; label: string; onOpen?: (() => void) | undefined; returnKey: string }) {
  if (!onOpen) return <>{children}</>;
  return <button type="button" className="sg-link" aria-label={label} data-return={returnKey} onClick={onOpen}>{children}</button>;
}

/** Arrow keys, Home and End along a row of tabs or bars. */
export function stepIndex(event: KeyboardEvent, index: number, count: number): number | null {
  const next = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1
    : event.key === "Home" ? 0 : event.key === "End" ? count - 1 : null;
  if (next === null) return null;
  event.preventDefault();
  return Math.max(0, Math.min(count - 1, next));
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    setWidth(node.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function Meter({ value, label }: { value: number | null; label: string }) {
  return <span className="sg-meter" role="img" aria-label={`${label}: ${value === null ? "not available" : `${value}%`}`} data-empty={value === null || undefined}>
    <i style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} />
  </span>;
}

export function ShareList({ items, total, format }: { items: ReadonlyArray<{ label: string; value: number }>; total: number; format: (value: number) => string }) {
  const top = Math.max(1, ...items.map((item) => item.value));
  return <dl className="sg-shares">{items.map((item) => <div key={item.label}>
    <dt>{item.label}</dt>
    <dd>
      <span aria-hidden="true"><i style={{ width: `${item.value / top * 100}%` }} /></span>
      <b>{format(item.value)}</b>
      <small>{total > 0 ? `${Math.round(item.value / total * 100)}%` : "—"}</small>
    </dd>
  </div>)}</dl>;
}
