import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { FadeArc } from "../LoadingUi";
import "./look.css";

/** One line across the top of a page: something the whole page is waiting on or
 * working under. Info is cobalt, warning is amber; `busy` swaps the icon for the
 * spinner. `action` is one `Button`. */
export function Notice({ tone = "info", icon: Icon, busy = false, action, children }: {
  tone?: "info" | "warning";
  icon: LucideIcon;
  busy?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return <div className="ui-notice" data-tone={tone} role="status" aria-live="polite" aria-busy={busy || undefined}>
    <span className="ui-notice-mark" aria-hidden="true">{busy ? <FadeArc size={16} aria-hidden="true" /> : <Icon size={16} />}</span>
    <p>{children}</p>
    {action}
  </div>;
}
