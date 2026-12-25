import { useState } from "react";
import { Check, Clock, Download, Pin, Plus, Search } from "lucide-react";
import { Button, IconButton, type ButtonKind } from "./Button";
import { Filters, Tabs, ViewSwitch } from "./Choice";
import { Notice } from "./Notice";
import { PageFrame, PageHeader } from "./PageFrame";
import "./look-preview.css";

const KINDS: Array<{ kind: ButtonKind; name: string; use: string; words: string }> = [
  { kind: "primary", name: "Primary", use: "The one main action", words: "Add task" },
  { kind: "confirm", name: "Confirm", use: "Finishing work only", words: "Submit" },
  { kind: "secondary", name: "Secondary", use: "Any other action", words: "Load more" },
  { kind: "quiet", name: "Quiet", use: "Minor, or beside another button", words: "Dismiss" },
];
const SIZES = [
  ["title", 46, "Page title"],
  ["title-small", 36, "Page title in a small window"],
  ["feature", 28, "Up next, dialog titles"],
  ["section", 22, "Section titles"],
  ["lead", 18, "Card titles, opening lines"],
  ["item", 16, "Row titles, reading text"],
  ["body", 14, "Buttons, tabs, fields"],
  ["small", 13, "Descriptions, details"],
  ["note", 12, "Column labels, dates, counts"],
] as const;
const WEIGHTS = [["regular", 400, "Reading text"], ["medium", 500, "Labels, tabs"], ["semibold", 600, "Buttons, row titles"], ["bold", 700, "Page titles"]] as const;

function Sheet({ sheet, name }: { sheet?: "lime" | "cobalt"; name: string }) {
  return <section className="look-sheet" data-sheet={sheet} aria-label={`Buttons on ${name}`}>
    <h2>Buttons on {name}</h2>
    <div className="look-grid">
      <span /><b>Ready</b><b>Busy</b><b>Disabled</b>
      {KINDS.map(({ kind, name: label, use, words }) => <div className="look-row" key={kind}>
        <p><strong>{label}</strong><small>{use}</small></p>
        <Button kind={kind} icon={kind === "confirm" ? Check : kind === "primary" ? Plus : undefined}>{words}</Button>
        <Button kind={kind} busy>{words}</Button>
        <Button kind={kind} disabled>{words}</Button>
      </div>)}
      <div className="look-row">
        <p><strong>Icon</strong><small>Always a 40px circle</small></p>
        <IconButton icon={Search} label="Search" />
        <IconButton icon={Search} label="Searching" busy />
        <IconButton icon={Search} label="Search is off" disabled />
      </div>
    </div>
  </section>;
}

/** Dev-only: every shared piece in every state, at `?preview-look`. */
export default function LookPreview() {
  const params = new URLSearchParams(location.search);
  const [width, setWidth] = useState<"standard" | "reading">(params.has("reading") ? "reading" : "standard");
  const [tab, setTab] = useState<"today" | "overdue" | "all">("today");
  const [filter, setFilter] = useState<"all" | "open" | "done">("open");
  const [view, setView] = useState<"day" | "week" | "month">("week");
  return <PageFrame width={width}>
    <PageHeader
      title="Shared look"
      help={{ label: "Page help", onOpen: () => undefined }}
      action={<Button kind="primary" icon={Download}>Page action</Button>}
      otto={{ onOpen: () => undefined }}
      refresh={{ busy: false, onRefresh: () => undefined }}
      profile={{ name: "Dana Whitfield", onOpen: () => undefined }}
    >
      <ViewSwitch label="Page width" value={width} onChange={setWidth} items={[{ id: "standard", label: "Standard" }, { id: "reading", label: "Reading" }]} />
    </PageHeader>
    <main className="look-preview">
      <Sheet name="paper" /><Sheet sheet="lime" name="lime" /><Sheet sheet="cobalt" name="cobalt" />
      <section className="look-sheet" aria-label="Choices">
        <h2>Choosing</h2>
        <div className="look-choice"><p><strong>Tabs</strong><small>Change what the page shows</small></p><Tabs label="Example tabs" panelId="look-panel" value={tab} onChange={setTab} items={[{ id: "today", label: "My Day", count: 2 }, { id: "overdue", label: "Overdue", count: 0 }, { id: "all", label: "All tasks", count: 14 }]} /></div>
        <div className="look-choice" id="look-panel" role="tabpanel" aria-labelledby={`look-panel-tab-${tab}`}><p><strong>Filters</strong><small>Narrow one list</small></p><Filters label="Example filters" value={filter} onChange={setFilter} items={[{ id: "all", label: "All", count: 14 }, { id: "open", label: "Open", count: 9 }, { id: "done", label: "Done", count: 5 }]} /></div>
        <div className="look-choice"><p><strong>Switch</strong><small>Same data, drawn another way</small></p><ViewSwitch label="Example switch" value={view} onChange={setView} items={[{ id: "day", label: "Day" }, { id: "week", label: "Week" }, { id: "month", label: "Month" }]} /></div>
        <div className="look-choice"><p><strong>Pressed</strong><small>A quiet button that stays on</small></p><Button kind="quiet" icon={Pin} aria-pressed>Pinned</Button></div>
      </section>
      <section className="look-sheet" aria-label="Notices">
        <h2>Notices</h2>
        <Notice icon={Clock} action={<Button>Check status</Button>}>Worktivity has not confirmed the change yet.</Notice>
        <Notice icon={Clock} busy>Waiting for Worktivity to confirm the change…</Notice>
        <Notice tone="warning" icon={Clock}>Task sync delayed. These numbers are from 9:32 AM.</Notice>
      </section>
      <section className="look-sheet look-type" aria-label="Type">
        <h2>Nine sizes, four weights</h2>
        {SIZES.map(([name, px, use]) => <p key={name}><small>{px}px</small><span style={{ fontSize: `var(--type-${name})` }}>{use}</span></p>)}
        <div className="look-weights">{WEIGHTS.map(([name, weight, use]) => <p key={name}><small>{weight}</small><span style={{ fontWeight: `var(--weight-${name})` }}>{use}</span></p>)}</div>
      </section>
    </main>
  </PageFrame>;
}
