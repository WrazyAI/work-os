import type React from "react";

/** One settings row: what it is, its plain-language consequence, and the
 * control. Shared by every settings group. */
export function Setting({ title, detail, icon, children }: { title: string; detail: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="setting">
      {icon ? <span className="setting-icon" aria-hidden="true">{icon}</span> : null}
      <div className="setting-copy"><strong>{title}</strong><small>{detail}</small></div>
      <div className="setting-action">{children}</div>
    </div>
  );
}
