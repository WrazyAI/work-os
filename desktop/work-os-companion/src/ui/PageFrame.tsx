import type { ReactNode } from "react";
import { CircleHelp, MessageCircle, RefreshCw } from "lucide-react";
import { ProfileAvatar } from "../ProfileSettings";
import { Button, IconButton } from "./Button";
import "./look.css";

/** The page's gutters, maximum width and title position. */
export function PageFrame({ width = "standard", className = "", children }: { width?: "standard" | "reading"; className?: string; children?: ReactNode }) {
  return <div className={`stage page-frame${className ? ` ${className}` : ""}`} data-width={width}>{children}</div>;
}

/** The page title and its buttons, always in this order: the page's own controls
 * (`children`), its main action, Ask Otto, refresh, avatar. `note` is the date or
 * a waiting count beside the title. Settings names its page below the header, so
 * it hides the title, keeps it for screen readers, and moves its guide in with the
 * buttons. */
export function PageHeader({ title, titleHidden = false, note, help, children, action, otto, refresh, profile }: {
  title: string;
  titleHidden?: boolean;
  note?: ReactNode;
  help?: { label: string; onOpen: () => void };
  children?: ReactNode;
  action?: ReactNode;
  otto?: { onOpen: () => void };
  refresh?: { busy: boolean; onRefresh: () => void };
  profile?: { name: string; avatarUrl?: string | null; onOpen: () => void };
}) {
  return <header className="page-header">
    <div className="page-header-title">
      <h1 className={titleHidden ? "sr-only" : undefined}>{title}</h1>
      {help && !titleHidden && <button type="button" className="page-header-help" title={help.label} aria-label={help.label} onClick={help.onOpen}><CircleHelp size={15} aria-hidden="true" /></button>}
      {note && <div className="page-header-note">{note}</div>}
    </div>
    <div className="page-header-actions">
      {help && titleHidden && <IconButton icon={CircleHelp} label={help.label} onClick={help.onOpen} />}
      {children}
      {action}
      {otto && <Button icon={MessageCircle} collapse title="Ask Otto" onClick={otto.onOpen}>Ask Otto</Button>}
      {refresh && <IconButton icon={RefreshCw} label="Refresh this page" busy={refresh.busy} onClick={refresh.onRefresh} />}
      {profile && <button type="button" className="ui-icon-button is-avatar" title="Open profile settings" aria-label={`Profile for ${profile.name}`} onClick={profile.onOpen}><ProfileAvatar name={profile.name} avatarUrl={profile.avatarUrl} /></button>}
    </div>
  </header>;
}
