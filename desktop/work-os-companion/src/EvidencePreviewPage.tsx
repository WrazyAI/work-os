import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import SidebarNav from "./SidebarNav";
import { applyAppearance } from "./appearance";
import { EvidenceView, type EvidenceStatus } from "./app/views/EvidenceView";
import { denseEvidenceRows, evidenceDayRows, evidenceEdgeRows, evidencePreviousRows, FIXTURE_DAY, FIXTURE_TIMEZONE, fixtureEvidenceFile } from "./evidenceFixtures";
import { shiftWorkOsDate } from "./dateFormat";
import type { EvidenceRow } from "./evidenceJournal";

/**
 * Development preview of the production Evidence page (`?preview-evidence`).
 * It renders the real view, slip, dialog, and file preview against invented
 * rows. `&paper=postmark` still opens the approved prototype for comparison.
 *
 * &theme=dark · &text=small · &rail=open
 * &state=loading|error|empty|stale|edge|dense|single
 */
const params = new URLSearchParams(window.location.search);

function rowsFor(state: string | null, date: string): EvidenceRow[] {
  if (date === shiftWorkOsDate(FIXTURE_DAY, -1)) return evidencePreviousRows;
  if (date !== FIXTURE_DAY || state === "empty") return [];
  if (state === "edge") return [...evidenceDayRows, ...evidenceEdgeRows];
  if (state === "dense") return denseEvidenceRows(200);
  if (state === "single") return evidenceDayRows.slice(0, 1);
  return evidenceDayRows;
}

export default function EvidencePreviewPage() {
  const [date, setDate] = useState(FIXTURE_DAY);
  const [state, setState] = useState(params.get("state"));
  const [note, setNote] = useState("");
  const dark = params.get("theme") === "dark";
  useEffect(() => {
    applyAppearance({ theme: dark ? "dark" : "light", textSize: params.get("text") === "small" ? "small" : "medium", mascotSize: "large" }, document.documentElement, dark);
    document.body.classList.add("paper-tasks-open");
    return () => document.body.classList.remove("paper-tasks-open");
  }, [dark]);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(""), 2600);
    return () => window.clearTimeout(timer);
  }, [note]);
  const loadFile = useCallback((evidence: { id: string }) => fixtureEvidenceFile(evidence.id), []);
  const status: EvidenceStatus = date === FIXTURE_DAY && (state === "loading" || state === "error") ? state : "ready";

  return <div className="workspace paper-evidence">
    <SidebarNav activeView="evidence" initiallyCollapsed={params.get("rail") !== "open"} onNavigate={() => setNote("This preview covers Evidence only.")} onNewChat={() => setNote("This preview covers Evidence only.")} />
    <div className="stage">
      <header className="masthead">
        <div><div className="masthead-title-row"><h1>Evidence</h1></div></div>
        <div className="mast-actions">
          <button type="button" className="icon" title="Refresh this page" aria-label="Refresh this page" onClick={() => setState(null)}><RefreshCw size={17} aria-hidden="true" /></button>
          <button type="button" className="avatar" aria-label="Profile for Preview Employee">PE</button>
        </div>
      </header>
      <EvidenceView
        date={date}
        today={FIXTURE_DAY}
        timezone={FIXTURE_TIMEZONE}
        rows={rowsFor(state, date)}
        status={status}
        stale={state === "stale"}
        onDate={setDate}
        onRetry={() => setState(null)}
        onOpenTask={(task) => setNote(`Opens the task drawer: ${task.title || "Linked task"}`)}
        loadFile={loadFile}
        onDownloadFile={(file) => setNote(`Downloads ${file.fileName}`)}
      />
      {note && <p role="status" style={{ position: "fixed", zIndex: 1500, bottom: 88, left: "50%", translate: "-50%", padding: "11px 20px", borderRadius: 24, background: "#191b16", color: "#fffef8", fontSize: 13 }}>{note}</p>}
    </div>
  </div>;
}
