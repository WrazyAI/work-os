import type { ReactNode } from "react";
import { CircleHelp, MessageCircle, RefreshCw } from "lucide-react";
import { ProfileAvatar } from "../ProfileSettings";
import { IconButton } from "./Button";
import "./look.css";

/** The page's gutters, maximum width and title position. Without a `width` it is
 * the plain stage, for pages that still set their own. */
export function PageFrame({ width, className = "", children }: { width?: "standard" | "reading"; className?: string; children?: ReactNode }) {
  return <div className={`stage${width ? " page-frame" : ""}${className ? ` ${className}` : ""}`} data-width={width}>{children}</div>;
}

/** The page title and its buttons, always in this order: the page's own controls
 * (`children`), its main action, Ask Otto, refresh, avatar. */
export function PageHeader({ title, help, children, action, otto, refresh, profile }: {
  title: string;
  help?: { label: string; onOpen: () => void };
  children?: ReactNode;
  action?: ReactNode;
  otto?: { onOpen: () => void };
  refresh?: { busy: boolean; onRefresh: () => void };
  profile?: { name: string; avatarUrl?: string | null; onOpen: () => void };
}) {
  return <header className="page-header">
    <div className="page-header-title">
      <h1>{title}</h1>
      {help && <button type="button" className="page-header-help" title={help.label} aria-label={help.label} onClick={help.onOpen}><CircleHelp size={15} aria-hidden="true" /></button>}
    </div>
    <div className="page-header-actions">
      {children}
      {action}
      {otto && <IconButton icon={MessageCircle} label="Ask Otto" onClick={otto.onOpen} />}
      {refresh && <IconButton icon={RefreshCw} label="Refresh this page" busy={refresh.busy} onClick={refresh.onRefresh} />}
      {profile && <button type="button" className="ui-icon-button is-avatar" title="Open profile settings" aria-label={`Profile for ${profile.name}`} onClick={profile.onOpen}><ProfileAvatar name={profile.name} avatarUrl={profile.avatarUrl} /></button>}
    </div>
  </header>;
}
