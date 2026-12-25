import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { useModalScrollLock } from "./modalScrollLock";
import { filterSettingsPages, settingsScope, type SettingsScope } from "./settingsNavigation";
import type { SettingsNavPage } from "./settingsSections";

const SCOPE_LABEL: Record<SettingsScope, string> = { personal: "Personal", workspace: "Workspace" };

/** Search across every Settings page the account can open. The native dialog
 * supplies the modal layer, focus trap, Escape, and focus restoration. The
 * page list already excludes pages this account may not see. */
export function SettingsFinder<T extends string>({ pages, active, onSelect, onClose }: {
  pages: SettingsNavPage<T>[];
  active: T;
  onSelect: (page: T) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const resultsId = useId();
  const [query, setQuery] = useState("");
  const results = filterSettingsPages(pages, query);
  const searching = query.trim().length > 0;
  const scopes = (["personal", "workspace"] as const).filter((scope) => pages.some((page) => settingsScope(page) === scope));
  const crossScope = scopes.length > 1;
  useModalScrollLock(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    inputRef.current?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  const choose = (page: T) => {
    // Close first: the dialog restores focus to its opener, then the owner
    // moves it to the new page or to the unsaved-changes question.
    dialogRef.current?.close();
    onSelect(page);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && event.target === inputRef.current) {
      // The default action would click the opener that regains focus.
      event.preventDefault();
      if (results[0]) choose(results[0].id);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = Array.from(resultsRef.current?.querySelectorAll<HTMLButtonElement>("[data-settings-result]") ?? []);
    if (!rows.length) return;
    event.preventDefault();
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowUp" && index <= 0) inputRef.current?.focus();
    else rows[event.key === "ArrowDown" ? Math.min(index + 1, rows.length - 1) : index - 1]?.focus();
  };

  const row = (page: SettingsNavPage<T>, index: number) => <button
    key={page.id}
    type="button"
    className={`settings-result${searching && index === 0 ? " is-best" : ""}`}
    data-settings-result={page.id}
    aria-current={page.id === active ? "page" : undefined}
    onClick={() => choose(page.id)}
  >
    <page.icon strokeWidth={1.8} aria-hidden="true" />
    <span className="settings-result-copy"><strong>{page.label}</strong><small>{page.description}</small></span>
    {crossScope && searching
      ? <span className="settings-result-group" data-scope={settingsScope(page)}>{SCOPE_LABEL[settingsScope(page)]}</span>
      : null}
    {searching && index === 0 ? <kbd aria-hidden="true">Enter</kbd> : <ChevronRight className="settings-result-open" aria-hidden="true" />}
  </button>;

  return <dialog
    ref={dialogRef}
    className="settings-finder"
    aria-label="Find a setting"
    // A close event is queued; one from a superseded mount must not dismiss
    // the dialog that has since reopened.
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
    onKeyDown={onKeyDown}
    onPointerDown={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
  >
    <div className="settings-finder-panel">
      <div className="settings-finder-search">
        <Search aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="searchbox"
          value={query}
          placeholder="Search settings"
          aria-label="Search settings"
          aria-controls={resultsId}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="button" aria-label="Close search" onClick={() => dialogRef.current?.close()}><X aria-hidden="true" /></button>
      </div>
      <nav id={resultsId} className="settings-finder-results" aria-label="Search results" ref={resultsRef}>
        {results.length === 0 ? <div className="settings-finder-empty">
          <strong>No settings match “{query.trim()}”</strong>
          <p>Try a different word, or browse every page.</p>
          <button type="button" className="quiet-action" onClick={() => { setQuery(""); inputRef.current?.focus(); }}>Clear search</button>
        </div>
          : searching || !crossScope ? results.map(row)
            : scopes.map((scope) => <section key={scope} aria-label={`${SCOPE_LABEL[scope]} settings`}>
              <h3>{SCOPE_LABEL[scope]}</h3>
              {results.filter((page) => settingsScope(page) === scope).map(row)}
            </section>)}
      </nav>
      <span className="sr-only" role="status">{searching ? `${results.length} setting${results.length === 1 ? "" : "s"} found` : ""}</span>
    </div>
  </dialog>;
}
