import { useRef, type ComponentProps } from "react";
import type { PayrollReviewStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { statusLabel } from "../data";
import { ExitMotion } from "../ExitMotion";
import { Drawer } from "../ui";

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
