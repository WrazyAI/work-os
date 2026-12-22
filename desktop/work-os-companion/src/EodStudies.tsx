import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleDashed, CircleCheck, Clock3, Plus, X, Video, FileText, GitPullRequest, Moon, Sun, Sparkles, NotebookPen } from "lucide-react";
import SidebarNav from "./SidebarNav";
import { EodHorizon, EodOrbit } from "./EodHorizon";
import "./styles/eod-studies.css";

const modes = ["Letter", "Horizon", "Guided"];
const sections = ["Completed", "In progress", "Next up"];
const questions = ["What did you finish?", "What’s still in motion?", "Where will you start tomorrow?"];
const icons = [CircleCheck, CircleDashed, ArrowRight];
const initial = [
  ["Reconciled September settlements", "Shipped the handoff checklist", "Refined approval controls in Work OS"],
  ["Testing the retry flow for failed previews"],
  ["Update the intake checklist"],
];
const ideas = [
  ["Reviewed the intake checklist", "Verified the EOD review flow"],
  ["Checking the release notes", "Reviewing mobile layouts"],
  ["Test the new retry flow", "Share the weekly release notes"],
];
const sources = [
  {label:"Tasks completed", Icon: CircleCheck, lines:initial[0]},
  {label:"Recaps", Icon: Clock3, lines:["10:20 AM · Reconciled September settlements","1:40 PM · Published the handoff checklist","3:15 PM · Refined approval controls","4:50 PM · Tested the retry flow"]},
  {label:"Pull requests", Icon: GitPullRequest, lines:["Work OS · Refine approval controls"]},
];

export default function EodStudies() {
  const params = new URLSearchParams(location.search);
  const [mode, setMode] = useState(Math.max(0, modes.findIndex(m => m.toLowerCase() === params.get("paper"))));
  const [step, setStep] = useState(0);
  const [rows, setRows] = useState(() => params.has("blank") ? [[],[],[]] as string[][] : initial);
  const [suggest, setSuggest] = useState(-1);
  const [loom, setLoom] = useState("");
  const [panel, setPanel] = useState("");
  const [summary, setSummary] = useState("");
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const filled = rows.map(lines => lines.some(s => s.trim()));
  const count = filled.filter(Boolean).length;
  const guided = mode === 2;
  function change(i:number, lines:string[]) {
    setRows(old => old.map((r,k) => i===k ? lines : r));
  }
  function add(i:number, text="") {
    change(i, [...rows[i],text]);
    setSuggest(-1);
    requestAnimationFrame(() => editor.current?.querySelectorAll<HTMLTextAreaElement>(`[data-field="${i}"]`)[rows[i].length]?.focus());
  }
  function show(title:string) {
    setPanel(title);
    dialog.current?.showModal();
    requestAnimationFrame(()=>dialog.current?.querySelector<HTMLButtonElement>("button")?.focus());
  }
  function switchView(i:number) {
    setMode(i);
    const url = new URL(location.href);
    url.searchParams.set("paper",modes[i].toLowerCase());
    history.replaceState(null,"",url);
  }
  const date = "Monday, September 14";
  const actions = <div className="eh-actions">
    <span>{count} of 3 sections filled</span>
    <button className="eh-cta" disabled={count<3} onClick={()=>show("Review report")}>Review report <ArrowRight/></button>
  </div>;
  const record = <aside className="eh-record">
    <h3>Day record</h3>
    {sources.map(({label,Icon,lines})=><button key={label} onClick={()=>show(label)}><Icon/>{label}<strong>{lines.length}</strong><ArrowUpRight/></button>)}
    <button onClick={()=>show("Loom video")}><Video/>{loom ? "Edit Loom video":"Add Loom video"}<span/>{loom?<Check/>:<Plus/>}</button>
  </aside>;
  return <div className="workspace preview-workspace eh">
    <SidebarNav activeView="review" initiallyCollapsed onNewChat={()=>show("Preview")} onNavigate={v=>{
      if(v==="day") location.search="?preview-today";
      else if(v!=="review") show("Preview");
    }}/>
    <div className="stage"><main className="eh-main" data-mode={mode}>
      <header className="eh-head"><h1>EOD review</h1>
        <nav aria-label="Prototype style">{modes.map((m,i)=><button key={m} aria-pressed={i===mode} onClick={()=>switchView(i)}>{m}</button>)}</nav>
        <button className="eh-theme" aria-label="Dark theme" aria-pressed={dark} onClick={()=>{document.documentElement.dataset.theme=dark?"light":"dark";setDark(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
        <span className="eh-avatar">DZ</span>
      </header>
      <div className="eh-body" key={mode}>
        {mode===1 && <header className="eh-banner"><EodHorizon/><div><small>MONDAY &nbsp; / &nbsp; 14 SEP 2026</small><h2>Day’s end</h2><span>Draft &nbsp; · &nbsp; {count} of 3 sections filled</span></div></header>}
        {guided && <nav className="eh-steps" aria-label="Report sections">
          {sections.map((s,i)=><button key={s} aria-current={step===i?"step":undefined} onClick={()=>{setSuggest(-1);setStep(i)}}>0{i+1} <b>{s}</b>{filled[i]&&<Check/>}</button>)}
          <button disabled={count<3} onClick={()=>show("Review report")}><FileText/> Review report <ArrowUpRight/></button>
        </nav>}
        <div className="eh-sheet" ref={editor}>
          {mode===0 && <header className="eh-letter">
            <div><small>DAILY REPORT &nbsp; / &nbsp; DRAFT</small><h2>{date}</h2><span>David Zahemen &nbsp; → &nbsp; Team lead</span></div>
            <div className="eh-post" aria-hidden><div><EodHorizon/></div><svg viewBox="0 0 120 58">{[9,19,29,39].map(y=><path key={y} d={`M2 ${y}q28 -12 56 0t58 0`}/>)}</svg></div>
          </header>}
          {sections.map((s,i)=>{
            if(guided && step!==i) return null;
            const Icon = icons[i];
            const available = ideas[i].filter(text=>!rows[i].includes(text));
            return <section className="eh-section" key={s}>
              {guided && <div className="eh-question"><EodOrbit step={i}/><small>{date}</small><h2>{questions[i]}</h2></div>}
              <div className="eh-section-title">{mode===0?<small>0{i+1}</small>:<Icon/>}<h3>{s}</h3>
                <button disabled={!available.length} aria-expanded={suggest===i} onClick={()=>setSuggest(suggest===i?-1:i)}><Sparkles/>{available.length?"Suggestions":"Added"}<ChevronDown/></button>
              </div>
              {suggest===i && <div className="eh-ideas">{available.map(t=><button key={t} onClick={()=>add(i,t)}><Plus/>{t}</button>)}</div>}
              {rows[i].map((line,k)=><div className="eh-line" key={k}><i/>
                <textarea rows={1} data-field={i} aria-label={s+" line "+(k+1)} value={line} placeholder="Write a short line…" onKeyDown={e=>{
                  if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();add(i)}
                }} onChange={e=>change(i,rows[i].map((v,j)=>j===k?e.target.value:v))}/>
                <button aria-label={"Remove "+s+" line "+(k+1)} onClick={()=>change(i,rows[i].filter((_,j)=>j!==k))}><X/></button>
              </div>)}
              <button className="eh-add" onClick={()=>add(i)}><Plus/>Add a line</button>
            </section>;
          })}
          {guided && <footer><button disabled={!step} onClick={()=>setStep(step-1)}><ArrowLeft/> Back</button>
            <button className="eh-cta" disabled={step===2 && count<3} onClick={()=>step===2?show("Review report"):setStep(step+1)}>{sections[step+1]??"Review report"} <ArrowRight/></button></footer>}
        </div>
        <div className="eh-aside">
          {mode===0 && <div className="eh-progress"><small>REPORT STATUS</small><h2>{count===3?"Ready for review":"Draft in progress"}</h2>
            <div>{filled.map((done,i)=><i key={i} data-filled={done}/>)}</div>{actions}</div>}
          {record}
          {mode===1 && <button className="eh-cta" disabled={count<3} onClick={()=>show("Review report")}>Review report<ArrowRight/></button>}
          <small className="eh-note"><NotebookPen/> Sample draft · Edits reset on reload</small>
        </div>
      </div>
      <dialog className="eh-dialog" ref={dialog} aria-labelledby="eh-heading" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
        <article><header><h2 id="eh-heading">{panel}</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></header>
          {panel==="Preview" && <p>This prototype covers EOD review only.</p>}
          {sources.filter(s=>s.label===panel).map(s=><div key={s.label}>{s.lines.map(t=><p key={t}>{t}</p>)}<small>Sample records · September 14</small></div>)}
          {panel==="Loom video" && <form onSubmit={e=>{e.preventDefault();setLoom(String(new FormData(e.currentTarget).get("video")).trim());dialog.current?.close()}}>
            <label>Optional Loom link<input type="url" name="video" placeholder="https://www.loom.com/share/…" defaultValue={loom} pattern="https://(www[.])?loom[.]com/share/.+"/></label>
            <button className="eh-cta">Save to draft<Check/></button></form>}
          {panel==="Review report" && <>
            <small>{date} · Sample report</small>
            {sections.map((s,i)=><section key={s}><h3>{s}</h3>{rows[i].filter(t=>t.trim()).map((t,k)=><p key={k}>{t}</p>)}</section>)}
            {loom && <p>{loom}</p>}
            <label>Summary<textarea rows={4} value={summary} onChange={e=>setSummary(e.target.value)} placeholder="Sum up the day…"/></label>
            <button onClick={()=>setSummary(rows.map(r=>r.filter(t=>t.trim()).join(". ")).join(". ")+".")}><Sparkles/>Use my lines</button>
            <footer><button onClick={()=>dialog.current?.close()}>Edit draft</button><button disabled={!summary.trim()} className="eh-cta" onClick={()=>setPanel("Submission preview")}>Preview submission<ArrowRight/></button></footer>
          </>}
          {panel==="Submission preview" && <><p>Your team lead would receive this report for review. Nothing has been sent.</p><button className="eh-cta" onClick={()=>dialog.current?.close()}>Back to draft</button></>}
        </article>
      </dialog>
    </main></div>
  </div>;
}
