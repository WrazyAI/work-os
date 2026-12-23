import { useRef, type ComponentProps } from "react";
import type { PayrollReviewStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollDateRange } from "@wrazy/work-os-shared/payroll/dates";
import { statusLabel } from "../data";
import { ExitMotion } from "../ExitMotion";
import { Drawer } from "../ui";

/** A window in the fewest words that still name both ends: "December 1–15,
 * 2026", "November 28 – December 4, 2026", or both full dates across years. */
export function periodText(from: string, through: string) {
  const full = payrollDateRange(from, through);
  const [start, end] = full.split(" – ");
  const first = /^(\w+) (\d+), (\d+)$/.exec(start ?? "");
  const last = /^(\w+) (\d+), (\d+)$/.exec(end ?? "");
  if (!first || !last || first[3] !== last[3]) return full;
  if (from === through) return start!;
  return first[1] === last[1] ? `${first[1]} ${first[2]}–${last[2]}, ${last[3]}` : `${first[1]} ${first[2]} – ${end}`;
}

export function ReviewState({ status, label }: { status: PayrollReviewStatus | "running"; label?: string }) {
  return <span className="pr-state" data-status={status}>{label ?? statusLabel(status)}</span>;
}

/** Sends a payroll write once per press. `isPending` only turns true on the next
 * render, so a fast double press would otherwise reach the server twice. */
export function useSendOnce<Input>(send: (input: Input) => Promise<unknown>) {
  const busy = useRef(false);
  return (input: Input) => {
    if (busy.current) return;
    busy.current = true;
    // The mutation reports its own error; this only waits for it to finish.
    void send(input).catch(() => undefined).finally(() => { busy.current = false; });
  };
}

/** Payroll's side panels and centred confirmations share one shell. */
export function PayrollPanel({ confirm, children, ...props }: Omit<ComponentProps<typeof Drawer>, "backdropClassName"> & { confirm?: boolean }) {
  return <Drawer {...props} width={props.width ?? (confirm ? 460 : 480)} backdropClassName={`dk-panel pr-panel${confirm ? " dk-confirm" : ""}`}>
    {children}
    <ExitMotion layer=".pr-panel" />
  </Drawer>;
}

/** The element that scrolls the page: the window frame's content when the app
 * draws its own title bar, the document otherwise. */
export function pageScroller(): HTMLElement {
  const shell = document.querySelector<HTMLElement>(".window-chrome-content");
  return shell && shell.scrollHeight > shell.clientHeight ? shell : document.documentElement;
}
