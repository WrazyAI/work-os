import { useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, ChevronLeft, Moon, Sun, X, Users, Clock3, CircleCheck, MessagesSquare, Layers, Files, type LucideIcon } from "lucide-react";
import type { AdminOverview, AdminOverviewPerson, AdminSection } from "./types";
import type { OverviewSignalProps } from "./OverviewSignal";
import { PersonMark } from "@wrazy/work-os-shared/ui/Portrait";
import { InboxPrint } from "./PaperAdminArt";
import "./paper-admin.css";
import { formatWorkOsDay, formatWorkOsDuration, formatWorkOsTime } from "../dateFormat";

const names=["Dispatch","Roster","Ledger"];
const attendance={active:"On shift",paused:"Paused",off_shift:"Off shift",unknown:"Not observed"};
const states=Object.keys(attendance) as (keyof typeof attendance)[];
const stats=[
  {label:"Tasks completed",key:"completed",icon:CircleCheck},
  {label:"Check-ins",key:"updates",icon:MessagesSquare},
  {label:"Recaps",key:"recaps",icon:Layers},
  {label:"Evidence records",key:"evidence",icon:Files},
] as const;
const date=(day:string,weekday=false)=>formatWorkOsDay(day,{weekday:weekday?"long":undefined});
type Queue={code:string;label:string;icon:LucideIcon;section:AdminSection;detail:string;action:string};
type Props={initial:string;data:AdminOverview;queues:readonly Queue[];navigate:OverviewSignalProps["onOpenSection"];openRecaps:()=>void};
function Face({person}:{person:AdminOverviewPerson}){
  return <PersonMark className="pa-portrait" personId={person.personId} name={person.displayName}/>;
}

export default function PaperAdmin({initial,data,queues,navigate,openRecaps}:Props){
  const [design,choose]=useState(()=>Math.max(0,names.findIndex(n=>n.toLowerCase()===(new URLSearchParams(location.search).get("paper")??initial))));
  const [focus,setFocus]=useState(0);
  const [metric,setMetric]=useState(0);
  const [selected,select]=useState(6);
  const [team,setTeam]=useState("active");
  const [feed,setFeed]=useState(false);
  const [dark,setDark]=useState(document.documentElement.dataset.theme==="dark" || new URLSearchParams(location.search).get("theme")==="dark");
  const [panel,setPanel]=useState("");
  const lead=useRef<HTMLElement>(null);
  const modal=useRef<HTMLDialogElement>(null);
  const {people,counts,series}=data;
  const rows=queues.flatMap(q=>{
    const item=data.attention.find(a=>a.code===q.code);
    return item?[{...q,...item}]:[];
  });
  const active=rows[focus]??rows[0];
  const now=series.slice(-7),prev=series.slice(-14,-7);
  const seriesOf=(m:number)=>now.map(d=>d[stats[m].key]);
  const values=seriesOf(metric),high=Math.max(...values,1);
  const sum=(v:number[])=>v.reduce((a,b)=>a+b,0);
  const total=sum(values), delta=total-sum(prev.map(d=>d[stats[metric].key]));
  const day=now[selected];
  const staff=people.filter(p=>p.attendance.state===team || team==="all");
  const on=people.filter(p=>p.attendance.state==="active");
  const show=(name:string)=>{setPanel(name);modal.current?.showModal();if(modal.current)modal.current.scrollTop=0};
  function switchTo(i:number){
    choose(i);
    const url=new URL(location.href);
    url.searchParams.set("paper",names[i].toLowerCase());
    history.replaceState(history.state,"",url);
  }
  const goPerson=(p:AdminOverviewPerson)=>navigate("people",{personId:p.personId});
  const tools=<div className="pa-tools">
    <strong>{date(data.date,true)}</strong><span>Sample · {formatWorkOsTime(data.generatedAt, "UTC")} UTC</span>
    <nav aria-label="Dashboard design">{names.map((n,i)=><button key={n} aria-pressed={i===design} onClick={()=>switchTo(i)}>{n}</button>)}</nav>
    <button aria-label="Dark theme" aria-pressed={dark} onClick={()=>{document.documentElement.dataset.theme=dark?"light":"dark";setDark(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
  </div>;
  const controls=<div className="pa-controls">
    <button aria-label="Previous issue" onClick={()=>setFocus((focus+rows.length-1)%rows.length)}><ChevronLeft/></button>
    <span>{focus+1} / {rows.length}</span>
    <button aria-label="Next issue" onClick={()=>setFocus((focus+1)%rows.length)}><ChevronRight/></button>
  </div>;
  const dispatch=active&&<section ref={lead} className="pa-dispatch">
    <div className="pa-top"><span><active.icon/>Needs attention</span>{controls}</div>
    <div className="pa-lead" aria-live="polite" key={active.code}>
      <div><h2>{["Disputed evidence","Reports to review","Missing reports","Overdue tasks"][focus]}</h2>
      <p>{[
        "One of Daniel Osei’s Worktivity records needs review.",
        "Amara Okafor and Ben Sato submitted their EOD reports.",
        "Elif Kaya and Farid Haddad each have two days outstanding.",
        active.message,
      ][focus]}</p>
      <button className="pa-action" onClick={()=>navigate(active.section)}>{active.action}<ArrowRight/></button></div>
      <InboxPrint index={focus}/>
    </div>
  </section>;
  const coverage=<section className="pa-coverage">
    <div className="pa-top"><span><Users/>Team now</span><button aria-label="View team" onClick={()=>{setTeam("all");show("Team now")}}><ArrowUpRight/></button></div>
    <h2>{on.length}<span> / {people.length} on shift</span></h2>
    <div className="pa-faces">{on.map(p=><button key={p.personId} title={p.displayName} aria-label={p.displayName} onClick={()=>goPerson(p)}><Face person={p}/></button>)}</div>
    <div className="pa-key">{states.slice(1).map(s=><button key={s} onClick={()=>{setTeam(s);show("Team now")}}><b>{people.filter(p=>p.attendance.state===s).length}</b>{attendance[s]}</button>)}</div>
  </section>;
  const issues=<section className="pa-issues">
    <div className="pa-top"><h2>Decision queue</h2><button onClick={()=>show("Decision queue")}>Details <ArrowUpRight/></button></div>
    {rows.map((r,i)=><button key={r.code} className="pa-line" aria-pressed={design===0?focus===i:undefined} onClick={()=>{setFocus(i);if(design!==0)show("Decision queue");else lead.current?.scrollIntoView({block:"nearest"})}}>
      <r.icon/><span>{r.label}</span><b>{r.count}</b><ChevronRight/>
    </button>)}
    {!rows.length&&<p>No decisions waiting.</p>}
  </section>;
  const staffFilters=<nav className="pa-filters" aria-label="Attendance">{[...states,"all" as const].map(s=><button key={s} aria-pressed={team===s} onClick={()=>setTeam(s)}>{s==="all"?"Everyone":attendance[s]} <b>{s==="all"?people.length:people.filter(p=>p.attendance.state===s).length}</b></button>)}</nav>;
  const list=staff.map(p=><button key={p.personId} className="pa-line" onClick={()=>goPerson(p)}><Face person={p}/><span>{p.displayName}<small>{p.roleProfile}</small></span><small>{attendance[p.attendance.state]}</small><ArrowUpRight/></button>);
  const roster=<section className="pa-roster">
    {staffFilters}
    <div className="pa-ids">{staff.map(p=><button className="pa-id" key={p.personId} onClick={()=>goPerson(p)}>
      <Face person={p}/><span className="pa-id-status">{attendance[p.attendance.state]}</span>
      <span className="pa-id-info"><b>{p.displayName}</b><small>{p.roleProfile}</small><ArrowUpRight/></span>
    </button>)}</div>
    {!staff.length&&<p>No team members in this group.</p>}
  </section>;
  const activity=<section className="pa-activity">
    <div className="pa-top"><h2>Recent activity</h2><button onClick={()=>setFeed(!feed)} aria-expanded={feed}>{feed?"Show less":"Show all"}<ChevronRight/></button></div>
    {data.recentActivity.slice(0,feed?undefined:4).map(a=><details key={a.id}>
      <summary><time>{formatWorkOsTime(a.at, "UTC")}</time><span>{a.title}</span><small>{a.personName}</small><ChevronRight/></summary>
      <p>{a.detail} · {a.provenance}</p>
      {a.personId&&<button onClick={()=>navigate("people",{personId:a.personId!})}>Open person <ArrowUpRight/></button>}
    </details>)}
  </section>;
  const metrics=<div className="pa-metrics">{stats.map(({label,icon:Icon},i)=><button key={label} aria-pressed={design===2?metric===i:undefined} onClick={()=>{setMetric(i);if(design!==2)show("Last seven workdays")}}>
    <span><Icon/>{label}</span><b>{sum(seriesOf(i))}</b>
    <i aria-hidden>{seriesOf(i).map((v,j)=><em key={j} style={{height:Math.max(5,v/Math.max(1,...seriesOf(i))*100)+"%"}}/>)}</i>
  </button>)}</div>;
  const chart=day&&<section className="pa-chart">
    <div className="pa-top"><span>{stats[metric].label}</span><span>Last 7 workdays</span></div>
    <div className="pa-number"><svg className="pa-etch" viewBox="0 0 155 77" fill="none" aria-hidden="true">
      {Array.from({length:29},(_,j)=><ellipse key={j} cx="78" cy="38" rx="72" ry="18" stroke="currentColor" strokeWidth=".75" transform={`rotate(${j*2-28} 78 38)`}/>)}
    </svg><strong>{total}</strong><span>{delta>0?"+":""}{delta} vs. previous 7</span></div>
    <div className="pa-plot" role="group" aria-label="Select workday" onKeyDown={e=>{
      const next=({ArrowLeft:Math.max(0,selected-1),ArrowRight:Math.min(now.length-1,selected+1),Home:0,End:now.length-1} as Record<string,number>)[e.key];
      if(next===undefined)return;
      e.preventDefault();select(next);e.currentTarget.querySelectorAll("button")[next]?.focus();
    }}>
      <svg viewBox="0 0 700 154" preserveAspectRatio="none" aria-hidden="true">
        <defs><pattern id="pa-lines" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M0 0V5" stroke="#dbff7a" strokeWidth="2.5"/></pattern></defs>
        <polygon points={"50,154 "+values.map((v,i)=>(50+i*100)+","+(141-v/high*120)).join(" ")+" 650,154"} fill="url(#pa-lines)" opacity=".55"/>
        <polyline points={values.map((v,i)=>(50+i*100)+","+(141-v/high*120)).join(" ")} fill="none" stroke="#dcff7a" strokeWidth="3" strokeLinejoin="round"/>
      </svg>
      {now.map((d,i)=><button key={d.date} tabIndex={selected===i?0:-1} aria-pressed={i===selected} aria-label={date(d.date)+", "+values[i]+" "+stats[metric].label} onClick={()=>select(i)}>
        <i style={{top:((141-values[i]/high*120)/154*100)+"%"}}/><span>{date(d.date)}</span></button>)}
    </div>
    <button className="pa-exact" onClick={()=>show("Workday totals")}>{date(day.date,true)} · {values[selected]} {stats[metric].label.toLowerCase()} <ArrowUpRight/></button>
  </section>;
  const receipt=<section className="pa-receipt">
    <div className="pa-top"><h2>Day sheet</h2><Clock3/></div><p>{date(data.date)} · {formatWorkOsTime(data.generatedAt, "UTC")} UTC</p>
    {([
      ["On shift",counts.onShift,"people"],["Tasks completed",counts.tasksCompletedToday,"tasks"],["Reports submitted",counts.reportsSubmittedToday,"review"],["Recaps reviewed",counts.recapsReviewedToday,"recaps"]
    ] as const).map(([label,n,to])=><button className="pa-line" key={label} onClick={()=>to==="recaps"?openRecaps():navigate(to,to==="tasks"?{taskView:"completed"}:undefined)}><span>{label}</span><b>{n}</b><ArrowUpRight/></button>)}
    <div className="pa-code" aria-hidden="true"/>
  </section>;
  return <div className="pa" data-design={design}>
    {tools}
    {!people.length?<p>No team records for this sample.</p>:<div className="pa-content" key={design}>
      {design===0&&<div className="pa-pair">{dispatch}{coverage}</div>}
      {design===1&&roster}
      {design===2&&<><div className="pa-pair">{chart}{receipt}</div>{metrics}</>}
      <div className="pa-columns">{issues}{activity}</div>
      {design!==2&&<section className="pa-week"><div className="pa-top"><h2>Last seven workdays</h2><button onClick={()=>navigate("insights")}>Insights <ArrowUpRight/></button></div>{metrics}</section>}
      <div className="pa-bottom"><button onClick={()=>{setTeam("all");show("Team now")}}>Everyone <ArrowUpRight/></button><button onClick={()=>show("Observed time")}>Observed time <ArrowUpRight/></button><button onClick={()=>show("Sources")}>Sources <ArrowUpRight/></button></div>
    </div>}
    <dialog ref={modal} aria-labelledby="pa-heading" onClick={e=>{if(e.target===modal.current)modal.current.close()}}>
      <article><header className="pa-top"><h2 id="pa-heading">{panel}</h2><button aria-label="Close" onClick={()=>modal.current?.close()}><X/></button></header>
        <div className="pa-scroll" key={panel}>
        {panel==="Decision queue"&&active&&<>{controls}<h3>{active.message}</h3><p>{active.detail}</p><button className="pa-action" onClick={()=>navigate(active.section)}>{active.action}<ArrowRight/></button></>}
        {panel==="Team now"&&<>{staffFilters}{list}</>}
        {panel==="Last seven workdays"&&chart}
        {panel==="Workday totals"&&day&&<><h3>{date(day.date,true)}</h3>{stats.map(s=><div key={s.key} className="pa-line"><span>{s.label}</span><b>{day[s.key]}</b></div>)}</>}
        {panel==="Observed time"&&<><p>Session time excluding pauses · last seven workdays</p>{data.timeSeries.slice(-7).reverse().map(d=><details key={d.date}><summary><span>{date(d.date)}</span>{formatWorkOsDuration(d.totalMinutes)}<ChevronRight/></summary>{d.people.map(p=><div className="pa-line" key={p.personId}><span>{p.name}</span>{formatWorkOsDuration(p.minutes)}</div>)}</details>)}</>}
        {panel==="Sources"&&Object.entries({Tasks:data.freshness.niftySyncedAt,Worktivity:data.freshness.worktivityObservedAt,GitHub:data.freshness.githubLastEventAt,Plans:data.freshness.lastPlanAt,Reports:data.freshness.lastReportSubmittedAt}).map(([k,v])=><div className="pa-line" key={k}><span>{k}</span>{v?date(v.slice(0,10))+" · "+formatWorkOsTime(v, "UTC")+" UTC":"Unavailable"}</div>)}
        </div>
      </article>
    </dialog>
  </div>;
}
