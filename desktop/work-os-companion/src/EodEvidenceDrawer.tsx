import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronRight, ExternalLink, FolderOpen, Paperclip, X } from "lucide-react";
import type { EodEvidenceGroup } from "./eodStructured";
import { useModalScrollLock } from "./modalScrollLock";

export type EodScreenshotContent = (portalTarget: HTMLElement) => ReactNode;

const SOURCE_MARKS: ReadonlyMap<string, string> = new Map([
  ["tasks", "/work-os-mark.svg"],
  // Provider assets: GitHub's Octicons and the Worktivity/Loom site marks.
  ["github", "/eod-evidence/github-mark.svg"],
  ["worktivity", "/eod-evidence/worktivity-mark.png"],
  ["loom", "/eod-evidence/loom-mark.png"],
]);

function RecordedItems({ group }: { group: EodEvidenceGroup }) {
  if (!group.items.length) return null;
  return <>
    <p className="eod-evidence-note">Recorded evidence · Read-only</p>
    <ul className="eod-evidence-records">
      {group.items.map((item, index) => <li key={`${item.id}-${index}`}>
        {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title} <ExternalLink size={13} aria-hidden /></a> : <strong>{item.title}</strong>}
        {item.summary ? <p>{item.summary}</p> : null}
        {item.meta || item.at ? <div className="eod-evidence-record-meta">
          {item.meta ? <small>{item.meta}</small> : null}
          {item.at ? <time dateTime={item.at}>{new Date(item.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time> : null}
        </div> : null}
      </li>)}
    </ul>
  </>;
}

export function EodEvidenceDrawer({ groups, screenshots, loomEditor, loomAttached, dayLabel, renderTriggers }: {
  groups: readonly EodEvidenceGroup[];
  screenshots?: EodScreenshotContent | null;
  loomEditor?: ReactNode;
  loomAttached?: boolean;
  dayLabel: string;
  /** Letter surfaces render their own day-record triggers through this hook. */
  renderTriggers?: (open: (trigger: HTMLButtonElement, preferredSource?: string) => void) => ReactNode;
}) {
  const id = useId();
  const drawer = useRef<HTMLDialogElement>(null);
  const loomLauncher = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const focusLoom = useRef(false);
  const [openDrawer, setOpenDrawer] = useState<HTMLDialogElement | null>(null);
  const [source, setSource] = useState("");
  useModalScrollLock(openDrawer !== null);

  const tabs = new Map<string, EodEvidenceGroup>();
  for (const group of groups) {
    const previous = tabs.get(group.source);
    tabs.set(group.source, previous ? { ...previous, items: [...previous.items, ...group.items] } : group);
  }
  if (screenshots && !tabs.has("worktivity")) tabs.set("worktivity", { source: "worktivity", label: "Worktivity", items: [] });
  if (loomEditor && !tabs.has("loom")) tabs.set("loom", { source: "loom", label: "Loom", items: [] });
  const sources = [...tabs.values()];
  const recordedSourceCount = sources.filter((group) => group.items.length || (group.source === "worktivity" && screenshots)).length;
  const selected = tabs.has(source) ? source : sources[0]?.source;

  useLayoutEffect(() => {
    if (openDrawer && focusLoom.current) {
      openDrawer.querySelector<HTMLElement>('.eod-evidence-loom input, .eod-evidence-loom a')?.focus();
      focusLoom.current = false;
    }
  }, [openDrawer]);

  const open = (trigger: HTMLButtonElement, preferredSource?: string) => {
    const dialog = drawer.current;
    if (!dialog) return;
    opener.current = trigger;
    focusLoom.current = preferredSource === "loom";
    if (preferredSource) setSource(preferredSource);
    dialog.showModal();
    setOpenDrawer(dialog);
  };

  const moveTabFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const index = buttons.findIndex((button) => button === event.target);
    if (index < 0) return;
    event.preventDefault();
    const destination = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    setSource(sources[destination].source);
    buttons[destination].focus();
  };

  return <>
    {renderTriggers ? renderTriggers(open) : <div className="eod-evidence-actions">
      {loomEditor ? <button type="button" ref={loomLauncher} aria-haspopup="dialog" aria-controls={id} className="eod-loom-launcher"
        onClick={(event) => open(event.currentTarget, "loom")}>
        <img src={SOURCE_MARKS.get("loom")} width={16} height={16} alt="" />
        {loomAttached ? "Manage Loom" : "Attach Loom"}
      </button> : null}
      <button type="button" aria-haspopup="dialog" aria-controls={id} className="eod-evidence-launcher" onClick={(event) => open(event.currentTarget)}>
        <span className="eod-evidence-launcher-icon"><Paperclip size={18} aria-hidden /></span>
        <span><strong>Evidence</strong><small>{recordedSourceCount ? `${recordedSourceCount} recorded ${recordedSourceCount === 1 ? "source" : "sources"}` : "No recorded sources"}</small></span>
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>}
    <dialog id={id} ref={drawer} className="eod-evidence-drawer" aria-labelledby={`${id}-title`}
      onClose={() => { setOpenDrawer(null); opener.current?.focus({ preventScroll: true }); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX >= bounds.right || event.clientY < bounds.top || event.clientY >= bounds.bottom) {
          event.currentTarget.close();
        }
      }}
    >
      <header className="eod-evidence-head">
        <div><h2 id={`${id}-title`}>Evidence</h2><p>{dayLabel === "today" ? "Today’s report" : dayLabel}</p></div>
        <button type="button" className="quiet-action" aria-label="Close evidence" title="Close evidence" onClick={() => drawer.current?.close()}><X size={18} aria-hidden /></button>
      </header>
      {openDrawer ? <>
        {sources.length ? <>
          <div className="eod-evidence-tabs" role="tablist" aria-label="Evidence sources" onKeyDown={moveTabFocus}>
            {sources.map(({ source, label, items }, index) => {
              const mark = SOURCE_MARKS.get(source);
              return <button type="button" key={source} id={`${id}-source-${index}`} role="tab" aria-controls={`${id}-panel-${index}`}
                aria-selected={selected === source} tabIndex={selected === source ? 0 : -1} onClick={() => setSource(source)}>
                {mark ? <img src={mark} width={16} height={16} alt="" className={source === "github" ? "eod-evidence-github-mark" : undefined} /> : <FolderOpen size={16} aria-hidden />}
                <span>{label}</span>{items.length ? <span className="eod-evidence-count">{items.length}</span> : null}
              </button>;
            })}
          </div>
          <div className="eod-evidence-body">
            {sources.map((group, index) => <div key={group.source} id={`${id}-panel-${index}`} role="tabpanel"
              aria-labelledby={`${id}-source-${index}`} tabIndex={0} hidden={group.source !== selected}>
              {group.source === selected ? <>
                <RecordedItems group={group} />
                {group.source === "worktivity" ? screenshots?.(openDrawer) : null}
                {group.source === "loom" ? loomEditor : null}
              </> : null}
            </div>)}
          </div>
        </> : <div className="eod-evidence-body"><p className="eod-evidence-note">No evidence was attached to this report.</p></div>}
      </> : null}
    </dialog>
  </>;
}
