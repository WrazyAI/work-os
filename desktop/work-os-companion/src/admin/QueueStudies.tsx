import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Clock3, Moon, Paperclip, Plus, Search, Sun, X } from "lucide-react";
import { adminRecapMatches, adminRecapStatusKey, sortAdminRecaps, type AdminRecapRow } from "@wrazy/work-os-shared/admin-recap-ledger";
import { displayTaskState, taskStatusLabel } from "../taskActions";
import { adminKeys, isoDaysAgo, type AdminTaskRow } from "./data";
import { adminTaskStatusRecord, TASK_SORT_COLUMNS, taskEffectiveDueDate, type TaskSortState } from "./TasksPage";
import { queueRows, views, type Roster, type TaskView } from "./taskPreviewModel";
import { Portrait, papers } from "./PaperAdminArt";
import { RecapLedgerView, type RecapLedgerFilters } from "./RecapLedger";
import { DatePrint, LedgerPrint, Stamp } from "./QueuePrints";
import "./queue-studies.css";

const editions=["Docket","Pinboard","Weekbook"] as const;
type Edition=typeof editions[number];
export function requestedEdition() {
  if (typeof window==="undefined") return;
  const name=new URLSearchParams(location.search).get("edition");
  return editions.find(e=>e.toLowerCase()===name);
}

function dateText(day:string,format:Intl.DateTimeFormatOptions={month:"short",day:"numeric"}) {
  return new Date(day+"T12:00:00Z").toLocaleDateString("en-US",{...format,timeZone:"UTC"});
}
function dayAt(date:string,n:number) {
  const d=new Date(date+"T12:00:00Z");
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}
function within(date:string|null|undefined,day:string,today:string,offset:number){
  return day?date===day:!!date&&date>=dayAt(today,offset-3)&&date<=dayAt(today,offset+3);
}
function Face({id}:{id?:string}) {
  const index=Number(id?.split("-")[1])-1;
  if(!papers[index])return null;
  return <span className="qt-face" style={{background:papers[index]}}><Portrait index={index}/></span>;
}

function Week({dates,today,day,pick,label,offset,move}:{offset:number;move:(n:number)=>void;dates:(string|null)[];today:string;day:string;pick:(day:string)=>void;label:string}) {

  const start=dayAt(today,offset-3);
  const days=Array.from({length:7},(_,i)=>dayAt(start,i));
  function shift(n:number){move(offset+n);pick("");}
  return <section aria-label={label} className="qt-week">
    <div className="qt-week-title"><DatePrint day={day||dayAt(today,offset)}/><div>
      <b>{label}</b><strong>{dateText(start)} – {dateText(days[6])}</strong>
      <div><button aria-label="Previous week" onClick={()=>shift(-7)}><ChevronLeft size={17}/></button>
        <button onClick={()=>{move(0);pick(today)}}>Today</button>
        <button aria-label="Next week" onClick={()=>shift(7)}><ChevronRight size={17}/></button></div>
    </div></div>
    <div className="qt-days">{days.map(d=>{
      const count=dates.filter(x=>x===d).length;
      return <button key={d} aria-label={dateText(d)+", "+count+" "+label.toLowerCase()} aria-pressed={day===d} data-today={today===d} onClick={()=>pick(day===d?"":d)}>
        <span>{dateText(d,{weekday:"short"})}</span><b>{Number(d.slice(-2))}</b>
        <span className="qt-dots" aria-hidden>{Array.from({length:Math.min(3,count)},(_,i)=><i key={i}/>)}{count>3?"+"+(count-3):null}</span>
      </button>;
    })}</div>
  </section>;
}

type Open=(id:string|undefined,pointer:boolean)=>void;
function Task({row,today,show,card=false}:{row:AdminTaskRow;today:string;show:Open;card?:boolean}){
  const due=taskEffectiveDueDate(row);
  const state=typeof row.completed==="boolean"?displayTaskState(adminTaskStatusRecord(row,today),today):null;
  const title=String(row.title||row.name||"Untitled task");
  const date=due===today?"Today":due===dayAt(today,1)?"Tomorrow":due?dateText(due):"No date";
  return <button className="qt-task" onClick={e=>show(String(row.id),e.detail>0)} data-status={state}>
    <span className="qt-line"><span className="qt-mark" aria-hidden>{row.completed?<Check size={16}/>:null}</span>
      <span><b>{title}</b><small>{card ? (row.priority?row.priority.charAt(0).toUpperCase()+row.priority.slice(1)+" priority":"") : row.project?.name??"No project"}
        {!!row.completion_evidence?.length && <span><Paperclip size={13}/> {row.completion_evidence.length}</span>}</small></span></span>
    <span className="qt-owner"><Face id={row.assignee_person_ids?.[0]}/>{row.assignees?.map(a=>a.displayName).join(", ")||"Unassigned"}</span>
    <span className="qt-date"><Clock3 size={14}/>{date}{due&&!row.due_date&&<small>Default</small>}</span>
    <span className="qt-status">{state?taskStatusLabel(state):"Unknown"}</span>
    <ArrowUpRight size={17}/>
  </button>;
}

function Board({rows,show,today,projects,project}:{rows:AdminTaskRow[];show:Open;today:string;projects:Map<string,string>;project:string}){
  return <div className="qt-board">{[...projects].map(([id,name],i)=>{
    const list=rows.filter(t=>(t.project?.id??"none")===id);
    if(!list.length||project&&id!==project)return null;
    return <section key={id}><div className="qt-band" data-ink={i%3}>
      <div><strong>{name}</strong><span>{list.length} {list.length===1?"task":"tasks"}</span></div><Stamp i={i%3}/>
    </div>{list.map(t=><Task key={t.id} row={t} today={today} show={show} card/>)}</section>;
  })}</div>;
}

// The sample frames use UTC wall-clock times. Align each interval with its
// printed label instead of the common timestamp in the old ledger fixtures.
function intervalClock(row:AdminRecapRow):AdminRecapRow {
  const hour=Number(row.label.split(":")[0]);
  if(!row.localDate||!Number.isInteger(hour)||hour<0||hour>22)return row;
  const stamp=(h:number,m="00")=>row.localDate+"T"+String(h).padStart(2,"0")+":"+m+":00Z";
  return {...row,timezone:"UTC",windowStart:stamp(hour),windowEnd:stamp(hour+1),generatedAt:stamp(hour+1,"05"),
    reviewedAt:row.reviewedAt?stamp(hour+1,"10"):null,payrollDate:row.payrollDate?row.localDate:null};
}

function Recaps({edition,today,roster,initial,person,state}:{edition:Edition;today:string;roster:Roster;initial:string|null;person:string;state:string|null}){
  const client=useQueryClient();
  const source=client.getQueryData<{intervals:AdminRecapRow[]}>(adminKeys.intervals({from:isoDaysAgo(29),to:today,limit:"200"}))?.intervals??[];
  const [filters,set]=useState<RecapLedgerFilters>({range:"30",status:"all",search:"",personId:person});
  const [day,pick]=useState("");
  const [offset,move]=useState(0);
  const [id,select]=useState(initial);
  const rows=sortAdminRecaps(source.map(intervalClock).filter(r=>r.generationStatus==="ready"&&(r.localDate??"")>=dayAt(today,1-Number(filters.range==="today"?1:filters.range))));
  const days=rows.filter(r=>adminRecapMatches(r,filters));
  const scoped=rows.filter(r=>edition!=="Weekbook" || within(r.localDate,day,today,offset));
  const visible=scoped.filter(r=>adminRecapMatches(r,filters));
  const selected=visible.find(r=>r.id===id)??null;
  const index=visible.indexOf(selected!);
  function close(){
    select(null);
    requestAnimationFrame(()=>Array.from(document.querySelectorAll<HTMLElement>("[data-admin-recap-row]")).find(el=>el.dataset.adminRecapRow===id)?.focus());
  }
  useEffect(()=>{
    if(!id)return;
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==="Escape")close();
      if(e.key!=="Tab"||window.innerWidth>1180)return;
      const controls=Array.from(document.querySelectorAll<HTMLElement>(".qt .admin-recap-folio :is(button:enabled,summary,a[href])")).filter(el=>el.getClientRects().length);
      const first=controls[0],last=controls.at(-1);
      if(first&&last&&(document.activeElement===(e.shiftKey?first:last)||document.activeElement?.classList.contains("admin-recap-folio"))){
        e.preventDefault();(e.shiftKey?last:first).focus();
      }
    };
    window.addEventListener("keydown",onKey);
    if(window.innerWidth<=1180)document.querySelector<HTMLElement>(".qt .admin-recap-folio")?.focus();
    return ()=>window.removeEventListener("keydown",onKey);
  },[id]);
  function filter(patch:Partial<RecapLedgerFilters>){select(null);set({...filters,...patch});if(patch.range){pick("");move(0)}}
  const buckets=rows.filter(r=>adminRecapMatches(r,{...filters,status:"all"}));
  return <div className="qt-recaps">
    {edition==="Weekbook" ? <Week offset={offset} move={move} label="Recaps" today={today} dates={days.map(r=>r.localDate??null)} day={day} pick={d=>{pick(d);select(null)}}/> :
      edition==="Pinboard"? <div className="qt-board qt-buckets">{(["awaiting","confirmed","amended","auto"] as const).map((status,i)=>
        <button className="qt-band" data-ink={i} key={status} aria-pressed={filters.status===status}
          onClick={()=>filter({status:filters.status===status?"all":status})}>
          <span><strong>{buckets.filter(r=>adminRecapStatusKey(r)===status).length}</strong>{["Awaiting review","Confirmed","Corrected","Auto-approved"][i]}</span>
          {i===3?<DatePrint day={today}/>:<Stamp i={i}/>}</button>)}</div>:
      <div className="qt-hero"><LedgerPrint recaps/><div><strong>{visible.length}</strong><span>Activity recaps</span></div>
        <button onClick={()=>filter({status:filters.status==="awaiting"?"all":"awaiting"})}>{filters.status==="awaiting"?"All statuses":buckets.filter(r=>adminRecapStatusKey(r)==="awaiting").length+" awaiting review"} <ArrowUpRight size={17}/></button>
      </div>}
    {day&&<button className="qt-clear" onClick={()=>pick("")}>{dateText(day)} <X size={15}/></button>}
    <RecapLedgerView rows={scoped} selected={selected} selectedId={id} today={today} filters={filters}
      people={roster.map(p=>({id:p.id,name:p.display_name}))} loading={state==="loading"}
      onFilters={filter} onSelect={select} onClose={close}
      onPrev={visible.length>1?()=>select(visible[(index+visible.length-1)%visible.length].id):undefined}
      onNext={visible.length>1?()=>select(visible[(index+1)%visible.length].id):undefined}/>
  </div>;
}

export function QueueStudies(props:{edition:Edition;tasks:AdminTaskRow[];roster:Roster;today:string;show:Open;recaps:boolean;
  initialView:TaskView;initialPerson?:string;initialRecapId:string|null;state:string|null;retry:()=>void;children:ReactNode}){
  const {today,tasks,show,roster,recaps,state}=props;
  const [edition,choose]=useState(props.edition);
  const [dark,theme]=useState(()=>new URLSearchParams(location.search).get("theme")==="dark");
  const [view,setView]=useState(props.initialView);
  const [person,setPerson]=useState(props.initialPerson??new URLSearchParams(location.search).get("person")??"");
  const [project,setProject]=useState("");
  const [search,setSearch]=useState("");
  const [sort,order]=useState<TaskSortState|null>(null);
  const [limit,extend]=useState(100);
  const [day,pick]=useState("");
  const [offset,move]=useState(0);
  const projects=new Map<string,string>();
  for(const t of tasks)projects.set(t.project?.id??"none",t.project?.name??"No project");
  const {groups,rows,recorded,more}=queueRows(tasks,today,{view,person,project,search,limit,sort:sort??(edition==="Weekbook"?{key:"due",direction:"asc"}:null)});
  const shown=rows.filter(t=>edition!=="Weekbook" || within(taskEffectiveDueDate(t),day,today,offset));
  const defaults=groups.Overdue.length-recorded;
  function switchTo(e:Edition,d:boolean){
    const url=new URL(location.href);
    url.searchParams.set("edition",e.toLowerCase());url.searchParams.set("theme",d?"dark":"light");
    history.replaceState(history.state,"",url);document.documentElement.dataset.theme=d?"dark":"light";
    choose(e);theme(d);if(e!==edition){pick("");move(0)}
  }
  function clear(){setPerson("");setProject("");setSearch("");pick("");move(0);extend(100);}
  const filters=!!(person||project||search||day||offset);
  return <div className="qt" data-edition={edition}>
    <div className="qt-tools">
      <div className="qt-switch" role="group" aria-label="Design studies">{editions.map(e=><button key={e} aria-pressed={edition===e} onClick={()=>switchTo(e,dark)}>{e}</button>)}</div>
      <button className="qt-theme" aria-label="Dark theme" aria-pressed={dark} onClick={()=>switchTo(edition,!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button>
      {!recaps&&<select aria-label="Sort tasks" value={sort?sort.key+sort.direction:""} onChange={e=>{
          const col=TASK_SORT_COLUMNS.find(c=>e.target.value===c.key+"asc"||e.target.value===c.key+"desc");
          order(col?{key:col.key,direction:e.target.value.endsWith("asc")?"asc":"desc"}:null);
        }}><option value="">{edition==="Weekbook"?"Due first":"Newest first"}</option>{TASK_SORT_COLUMNS.map(c=><optgroup key={c.key} label={c.label}>
          {(["asc","desc"] as const).map(d=><option value={c.key+d} key={d}>{c.label} · {c.directions[d]}</option>)}</optgroup>)}</select>}
      {!recaps&&<button className="qt-add" onClick={e=>show(undefined,e.detail>0)}><Plus size={18}/>Add task</button>}
    </div>
    {state==="error"?<div className="qt-empty" role="alert">Couldn’t load records. <button onClick={props.retry}>Retry</button></div>:
    state==="loading"?<div className="qt-empty" role="status">Loading records…</div>:
    recaps?<Recaps key={edition} edition={edition} today={today} roster={roster} initial={props.initialRecapId} person={person} state={state}/>:
    <>
      {edition==="Docket"&&<div className="qt-hero">
        <LedgerPrint/><div><strong>{groups.Open.length}</strong><span>Open tasks</span></div>
        <button onClick={()=>setView(view==="Overdue"?"Open":"Overdue")}>
          <span><b>{groups.Overdue.length} overdue</b><small>{recorded} recorded · {defaults} by default</small></span><ArrowUpRight size={20}/>
        </button>
      </div>}
      {edition==="Weekbook"&&<Week offset={offset} move={move} dates={rows.map(taskEffectiveDueDate)} today={today} day={day} pick={pick} label="Due dates"/>}
      <div className="qt-filters">
        <div role="group" aria-label="Task views" className="qt-views">{views.map(v=>
          <button key={v} aria-pressed={view===v} onClick={()=>{setView(v);extend(100)}}>{v} <span>{edition==="Weekbook"?groups[v].filter(t=>within(taskEffectiveDueDate(t),day,today,offset)).length:groups[v].length}</span></button>)}</div>
        <label><Search size={16}/><input placeholder="Search tasks" aria-label="Search loaded tasks" type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <select value={person} aria-label="Filter by person" onChange={e=>{setPerson(e.target.value);extend(100)}}><option value="">All people</option>
          {roster.map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}</select>
        <select value={project} aria-label="Filter by project" onChange={e=>{setProject(e.target.value);extend(100)}}><option value="">All projects</option>
          {[...projects].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>

      </div>
      {(filters||more)&&<div className="qt-result" role="status">{day&&dateText(day)+" · "}{shown.length} shown{more&&" · Search and sort apply to loaded tasks"}
        {filters&&<button onClick={clear}>Clear filters <X size={14}/></button>}</div>}
      {!shown.length?<div className="qt-empty">No tasks {filters?"match these filters":"in this view"}</div>:
      edition==="Pinboard"?<Board rows={shown} projects={projects} project={project} today={today} show={show}/>:
      <div className="qt-sheet"><div className="qt-columns"><span>Task</span><span>Assigned to</span><span>Due date</span><span>Status</span></div>
        {shown.map(t=><Task key={t.id} row={t} today={today} show={show}/>)}</div>}
      {more&&<button className="qt-clear" onClick={()=>extend(limit+100)}>Show more</button>}
      <small className="qt-note">Default due dates fall one day after creation.</small>
    </>}
    {props.children}
  </div>;
}
