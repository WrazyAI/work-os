import { useRef, useState } from "react";
import { ArrowUpRight, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Moon, Sun, X, Check, Clock3, MessagesSquare, ChartNoAxesColumn, List, Disc3 } from "lucide-react";
import SidebarNav from "./SidebarNav";
import { Plot, Seal, Vinyl } from "./InsightPrints";
import { editions, metrics, sample, fmt, short, sum, value, tools } from "./insightPrintData";
import "./styles/insight-studies.css";

const icons = [Check, Clock3, MessagesSquare];
export default function InsightStudies(){
  const [edition,setEdition]=useState(()=>Math.max(0,editions.findIndex(n=>n.toLowerCase()===new URLSearchParams(location.search).get("paper"))));
  const [metric,setMetric]=useState(0);
  const [length,setLength]=useState(7);
  const [page,setPage]=useState(0);
  const [day,setDay]=useState(4);
  const [track,setTrack]=useState(0);
  const [panel,setPanel]=useState("");
  const [dark,setDark]=useState(document.documentElement.dataset.theme==="dark");
  const dialog=useRef<HTMLDialogElement>(null);
  const scrollBody=useRef<HTMLDivElement>(null);
  const period=(p:number)=>Array.from({length},(_,i)=>sample((p+1)*length-i-1));
  const days=period(page), prior=period(page+1);
  const totals=metrics.map((_,i)=>sum(days,d=>d.numbers[i]));
  const deltas=totals.map((n,i)=>n-sum(prior,d=>d.numbers[i]));
  const current=days[day];
  const apps=tools.map((_,i)=>sum(days,d=>d.apps[i]));
  const plan=sum(days,d=>d.planned),finished=sum(days,d=>d.finished);
  const percent=plan?Math.round(finished/plan*100):0;
  const orbit=edition===1, studio=edition===2;
  const delta=deltas[metric];
  const previous="previous "+length+" days";
  function show(title:string){
    setPanel(title);
    dialog.current?.showModal();
    if(scrollBody.current) scrollBody.current.scrollTop=0;
  }
  function choose(i:number){
    setEdition(i);
    const url=new URL(location.href);
    url.searchParams.set("paper",editions[i].toLowerCase());
    history.replaceState(null,"",url);
  }
  const dates=short(days[0].date)+" – "+short(days[length-1].date)+", 2026";
  const total=<div className="ip-total" aria-live="polite">
    <strong>{value(totals[metric],metric)}</strong>
    <div><h2>{metrics[metric]}</h2>
    <p>{delta?value(Math.abs(delta),metric)+(delta>0?" more":metric===1?" less":" fewer"):"Same as last period"}{delta!==0&&" than the "+previous}</p></div>
  </div>;
  const plot=<Plot {...{days,metric,edition}} selected={day} select={setDay}/>;
  const pick=<div className="ip-pick">
    <div><b>{fmt(current.date,{weekday:"long",month:"short",day:"numeric"})}</b>
    <p>{metric===2?current.notes.length+" check-ins":current.numbers[0]+" tasks completed"} · {value(current.numbers[1],1)} in sessions</p></div>
    <button aria-label="Previous day" disabled={!day} onClick={()=>setDay(day-1)}><ChevronLeft/></button>
    <button aria-label="Next day" disabled={day===length-1} onClick={()=>setDay(day+1)}><ChevronRight/></button>
    <button className="ip-open" onClick={()=>show("Day record")}>View day<ArrowUpRight/></button>
  </div>;
  const planBlock=<div className="ip-plan" aria-live="polite" aria-atomic="true">
    <div className="ip-title">
      <div><h2>Plan progress</h2><small>{fmt(current.date,{weekday:"long",month:"short",day:"numeric"})}</small></div>
      <button aria-label="View selected day record" onClick={()=>show("Day record")}><ArrowUpRight/></button>
    </div>
    <Seal percent={current.planned ? Math.round(current.finished/current.planned*100) : null}/>
    <p>{current.planned ? <><b>{current.finished} of {current.planned}</b> planned tasks completed</> : "No plan recorded"}
      {current.tasks.length>current.finished && <small>{current.tasks.length-current.finished} completed outside the plan</small>}
    </p>
  </div>;
  const vinyl=<div className="ip-mix"><div className="ip-title"><Disc3/><h2>App time</h2><button aria-label="App time breakdown" onClick={()=>show("App time")}><ArrowUpRight/></button></div>
    <Vinyl active={track} choose={setTrack}/>
    <div className="ip-tracks">{tools.map((t,i)=><button key={t} aria-pressed={track===i} onClick={()=>{setTrack(i);show(t)}}><small>0{i+1}</small>{t}<b>{value(apps[i],1)}</b></button>)}</div>
  </div>;
  const nav=<nav className="ip-metrics" aria-label="Chart metric">{metrics.map((m,i)=>{
    const Icon=icons[i];
    return <button key={m} aria-pressed={metric===i} onClick={()=>setMetric(i)}><Icon/>{m}</button>;
  })}</nav>;
  const daily=<div className="ip-daily" aria-live="polite">
    <div className="ip-title"><h2>{fmt(current.date,{weekday:"long",month:"short",day:"numeric"})}</h2>
    <button aria-label="Previous day" disabled={!day} onClick={()=>setDay(day-1)}><ChevronLeft/></button>
    <button aria-label="Next day" disabled={day===length-1} onClick={()=>setDay(day+1)}><ChevronRight/></button></div>
    {metrics.map((name,i)=><button key={name} onClick={()=>show("Day record")}><span>{name}</span><b>{value(current.numbers[i],i)}</b><ArrowUpRight/></button>)}
    <p>{current.planned?current.finished+" of "+current.planned+" planned tasks completed":"No plan recorded"}</p>
  </div>;
  return <div className="workspace preview-workspace ip">
    <SidebarNav activeView="insights" initiallyCollapsed onNavigate={v=>{if(v==="day")location.search="?preview-today";else if(v!=="insights")show("Prototype")}} onNewChat={()=>show("Prototype")}/>
    <div className="stage"><main className="ip-main" data-style={edition}>
      <header className="ip-head"><h1>Insights</h1>
        <nav aria-label="Design">{editions.map((e,i)=><button key={e} aria-pressed={i===edition} onClick={()=>choose(i)}>{e}</button>)}</nav>
        <button aria-label="Dark theme" aria-pressed={dark} onClick={()=>{document.documentElement.dataset.theme=dark?"light":"dark";setDark(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
        <span>DZ</span>
      </header>
      <div className="ip-tools">
        <div><button aria-label="Previous period" disabled={page===2} onClick={()=>setPage(page+1)}><ChevronLeft/></button>
        <b>{dates}</b><button aria-label="Next period" disabled={!page} onClick={()=>setPage(page-1)}><ChevronRight/></button></div>
        <nav aria-label="Date range">{[7,30].map(n=><button key={n} aria-pressed={n===length} onClick={()=>{if(n!==length){setDay(n-1);setLength(n);setPage(0)}}}>{n} days</button>)}</nav>
      </div>
      <div className="ip-layout" key={edition}>
        {orbit?<div className="ip-sky">
          <div className="ip-orbit-info">{nav}{total}{daily}</div>
          <div className="ip-dial">{plot}<div className="ip-core"><strong>{value(current.numbers[metric],metric)}</strong><span>{short(current.date)}</span></div></div>
        </div>:<div className="ip-ticket">
          <div className="ip-graph">{nav}{total}{plot}{pick}</div>
          {studio?vinyl:planBlock}
        </div>}
        <div className="ip-links">
          {(studio||orbit)&&<button onClick={()=>show("Daily breakdown")}><Seal percent={percent}/><span>Plan progress<small>{finished} of {plan} completed</small></span><ArrowUpRight/></button>}
          <button onClick={()=>show("Compare periods")}><ChartNoAxesColumn/><span>Compare periods<small>Against the {previous}</small></span><ArrowUpRight/></button>
          {!studio&&<button onClick={()=>show("App time")}><Disc3/><span>App time<small>{value(apps.reduce((a,b)=>a+b,0),1)} recorded</small></span><ArrowUpRight/></button>}
          {!orbit&&<button onClick={()=>show("Daily breakdown")}><List/><span>Daily breakdown<small>All {length} days</small></span><ArrowUpRight/></button>}
        </div>
        <footer>Sample data · {dates}</footer>
      </div>
      <dialog className="ip-dialog" aria-labelledby="ip-heading" ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
        <article><header><h2 id="ip-heading">{panel}</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></header>
          <div className="ip-scroll" ref={scrollBody} tabIndex={0} role="region" aria-labelledby="ip-heading">
          {panel==="Prototype"&&<p>This study covers personal Insights only.</p>}
          {panel==="Day record"&&<><div className="ip-picker"><button aria-label="Previous date" disabled={!day} onClick={()=>setDay(day-1)}><ArrowLeft/></button>
            <b>{fmt(current.date,{weekday:"long",month:"long",day:"numeric"})}</b><button aria-label="Next date" disabled={day===length-1} onClick={()=>setDay(day+1)}><ArrowRight/></button></div>
            {current.planned?<><h3>Daily focus</h3><p>{current.focus}</p><p>{current.finished} of {current.planned} planned tasks completed</p>
              <h3>Tasks completed · {current.tasks.length}</h3>{current.tasks.map(t=><div className="ip-row" key={t}><Check/>{t}</div>)}
              <h3>Check-ins · {current.notes.length}</h3>{current.notes.map(t=><p key={t}>{t}</p>)}
              <h3>Session time · {value(current.numbers[1],1)}</h3><p>Recorded app time is separate from clocked sessions.</p>
              {tools.map((t,i)=><div className="ip-row" key={t}>{t}<b>{value(current.apps[i],1)}</b></div>)}</>:<p>No work recorded.</p>}
            <button className="ip-more" onClick={()=>show("Daily breakdown")}>All days <ArrowRight/></button></>}
          {panel==="Daily breakdown"&&<><p>{dates} · {finished} of {plan} planned tasks completed ({percent}%)</p><div className="ip-dayrow"><span>Date</span><span>Tasks done</span><span>Plan</span><span>Session</span></div>
            {days.map((d,i)=><button className="ip-dayrow" key={i} onClick={()=>{setDay(i);show("Day record")}}><span>{short(d.date)}</span><span>{d.tasks.length}</span><span>{d.planned?d.finished+" / "+d.planned:"—"}</span><span>{value(d.numbers[1],1)}</span><ArrowUpRight/></button>).reverse()}</>}
          {panel==="Compare periods"&&<><p>{dates} compared with {short(prior[0].date)} – {short(prior[length-1].date)}</p>
            {metrics.map((m,i)=><section key={m}><h3>{m}</h3>{[totals[i],totals[i]-deltas[i]].map((n,k)=><div className="ip-row" key={k}><span>{k?"Previous":"Current"}</span><i style={{width:n/Math.max(totals[i],totals[i]-deltas[i],1)*48+"%"}}/><b>{value(n,i)}</b></div>)}</section>)}</>}
          {tools.includes(panel)&&<><p>{dates}</p><h3>{value(apps[track],1)} recorded by Worktivity</h3>{days.map(d=><div key={short(d.date)} className="ip-row"><span>{short(d.date)}</span><i style={{width:d.apps[track]/Math.max(...days.map(r=>r.apps[track]),1)*48+"%"}}/><b>{value(d.apps[track],1)}</b></div>).reverse()}</>}
          {panel==="App time"&&<><p>{dates}</p><h3>{value(apps.reduce((a,b)=>a+b,0),1)} recorded by Worktivity</h3>
            {tools.map((t,i)=><div className="ip-row" key={i}><span>{t}</span><i style={{width:apps[i]/Math.max(...apps,1)*48+"%"}}/><b>{value(apps[i],1)}</b></div>)}
            <p>App time is measured separately from clocked sessions. It doesn’t establish task completion.</p></>}
          </div>
        </article>
      </dialog>
    </main></div>
  </div>;
}
