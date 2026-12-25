import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock, X } from "lucide-react";
import { displayUpdateVersion } from "./updater";
import { useModalScrollLock } from "./modalScrollLock";
import { type ChangelogHistoryEntry } from "./whatsNew";
import { Button, IconButton } from "./ui/Button";
import { formatWorkOsDay } from "./dateFormat";

const HISTORY_PAGE_SIZE = 20;

/** Read-only changelog history: every logged release, newest first. The version
 * and its date stand in their own column and stay in view while that release's
 * notes scroll past. Twenty releases render per page; Show more appends the next
 * page. Memoized: the app behind the sheet re-renders on its own clock. */
export const ChangelogHistory = memo(function ChangelogHistory({ entries, visibleCount, onShowMore }: {
  entries: ChangelogHistoryEntry[];
  visibleCount: number;
  onShowMore: () => void;
}) {
  const visible = entries.slice(0, Math.max(HISTORY_PAGE_SIZE, visibleCount));
  const hidden = entries.length - visible.length;
  return (
    <div className="whats-new-history">
      {visible.map((entry) => (
        <section className="whats-new-release" key={entry.version}>
          <header>
            <h3><span className="sr-only">Version </span>{displayUpdateVersion(entry.version)}</h3>
            {entry.date ? <time className="whats-new-date" dateTime={entry.date}>{formatWorkOsDay(entry.date)}</time> : null}
            {entry.installed && <span className="whats-new-installed">This version</span>}
          </header>
          {entry.bullets.length > 0
            ? <ul className="whats-new-list">{entry.bullets.map((bullet, index) => <li key={`${entry.version}-${index}`}><ReleaseNote text={bullet} /></li>)}</ul>
            : <p className="whats-new-empty">No notes were logged for this build.</p>}
        </section>
      ))}
      {hidden > 0 && (
        <Button kind="quiet" onClick={onShowMore}>Show more</Button>
      )}
    </div>
  );
});

/** A note's opening sentence, or the clause before its colon, says what changed;
 * the rest is detail. Splitting them lets a long release be scanned. A note with
 * no detail has nothing to stand out from, so it stays plain. */
function ReleaseNote({ text }: { text: string }) {
  const parts = /^(.+?(?::|[.!?](?=\s+[\p{Lu}“"])))\s+(.+)$/su.exec(text);
  return parts ? <><strong>{parts[1]}</strong> <span>{parts[2]}</span></> : <>{text}</>;
}

/* Read-only post-install changelog modal (docs/design/patterns/paper-sheets.md):
 * one paper sheet below the title bar, header/body/footer regions, Esc/backdrop
 * close and focus handling inherited from App's modal plumbing. */
export function WhatsNewModal({ displayVersion, bullets, history = [], onClose }: {
  displayVersion: string;
  bullets: string[];
  history?: ChangelogHistoryEntry[];
  onClose: () => void;
}) {
  const [view, setView] = useState<"latest" | "history">("latest");
  const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE);
  const showMore = useCallback(() => setVisibleCount((count) => count + HISTORY_PAGE_SIZE), []);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const shipped = history.find((entry) => entry.installed)?.date ?? null;
  const olderCount = history.filter((entry) => !entry.installed).length;
  useModalScrollLock(true);

  useEffect(() => {
    if (view === "history") headingRef.current?.focus();
  }, [view]);

  return <div className="paper-sheet-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
    <section className="paper-sheet whats-new-modal" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
      <header>
        <div>
          <h2 id="whats-new-title" ref={headingRef} tabIndex={-1}>
            {view === "history" ? "Update history" : `Version ${displayVersion}`}
          </h2>
          {view === "history"
            ? <p>{history.length} logged update{history.length === 1 ? "" : "s"}</p>
            : shipped ? <p>What changed on <time dateTime={shipped}>{formatWorkOsDay(shipped)}</time></p> : <p>What changed</p>}
        </div>
        <IconButton icon={X} label="Close changelog" onClick={onClose} />
      </header>
      <div className="paper-sheet-body" key={view}>
        {view === "history"
          ? <ChangelogHistory entries={history} visibleCount={visibleCount} onShowMore={showMore} />
          : bullets.length > 0
            ? <ul className="whats-new-list">{bullets.map((bullet, index) => <li key={index}><ReleaseNote text={bullet} /></li>)}</ul>
            : <p className="whats-new-empty">No changelog notes shipped with this build.</p>}
      </div>
      <footer>
        {view === "history"
          ? <Button kind="quiet" icon={ArrowLeft} onClick={() => setView("latest")}>Back to {displayVersion}</Button>
          : olderCount > 0
            ? <Button kind="quiet" icon={Clock} onClick={() => setView("history")}>Check older updates</Button>
            : null}
        <Button kind="primary" onClick={onClose}>Close</Button>
      </footer>
    </section>
  </div>;
}
