import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { FadeArc } from "../LoadingUi";
import "./look.css";

/** Primary: the one main action. Confirm: finishing work (Mark complete, Submit, Approve).
 * Secondary: outlined. Quiet: words only. Danger: outlined in red, for deleting or discarding. */
export type ButtonKind = "primary" | "confirm" | "secondary" | "quiet" | "danger";

type Native = Omit<ComponentPropsWithRef<"button">, "children">;

/** A busy button keeps its focus, so it is aria-disabled and swallows presses. */
function busyProps(busy: boolean, onClick: Native["onClick"]) {
  if (!busy) return { onClick };
  return { "aria-busy": true, "aria-disabled": true, onClick: (event: MouseEvent<HTMLButtonElement>) => { event.preventDefault(); event.stopPropagation(); } };
}

export function Button({ kind = "secondary", icon: Icon, trailingIcon: Trailing, busy = false, collapse = false, className = "", children, onClick, ...rest }: Native & {
  kind?: ButtonKind;
  icon?: LucideIcon;
  trailingIcon?: LucideIcon;
  busy?: boolean;
  /** In a narrow page, shrink to an icon circle. The words stay for screen readers. */
  collapse?: boolean;
  children: ReactNode;
}) {
  return <button type="button" {...rest} {...busyProps(busy, onClick)} className={`ui-button ${className}`.trim()} data-kind={kind} data-collapse={collapse || undefined}>
    {busy ? <FadeArc size={16} aria-hidden="true" /> : Icon && <Icon size={16} aria-hidden="true" />}
    <span>{children}</span>
    {Trailing && <Trailing size={15} aria-hidden="true" />}
  </button>;
}

/** A link that looks like a button, for opening something outside the app. */
export function ButtonLink({ kind = "secondary", icon: Icon, trailingIcon: Trailing, className = "", children, ...rest }: Omit<ComponentPropsWithRef<"a">, "children"> & { kind?: ButtonKind; icon?: LucideIcon; trailingIcon?: LucideIcon; children: ReactNode }) {
  return <a {...rest} className={`ui-button ${className}`.trim()} data-kind={kind}>
    {Icon && <Icon size={16} aria-hidden="true" />}
    <span>{children}</span>
    {Trailing && <Trailing size={15} aria-hidden="true" />}
  </a>;
}

/** The one icon-only button: a 40px circle, named in words. Outlined, or with no
 * outline (`quiet`) when it repeats down a list. */
export function IconButton({ icon: Icon, label, quiet = false, busy = false, className = "", onClick, ...rest }: Native & { icon: LucideIcon; label: string; quiet?: boolean; busy?: boolean }) {
  return <button type="button" title={label} {...rest} {...busyProps(busy, onClick)} aria-label={label} className={`ui-icon-button ${className}`.trim()} data-quiet={quiet || undefined}>
    {busy ? <FadeArc size={17} aria-hidden="true" /> : <Icon size={17} aria-hidden="true" />}
  </button>;
}
