import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, ArrowLeftRight, Bell, BriefcaseBusiness, Check, CheckCheck, ChevronDown, ChevronRight, Clock3, FileText, Gauge, Images, LayoutDashboard, ListChecks, Menu, MessageSquareText, Moon, PanelLeftClose, Settings, ShieldCheck, Sparkles, SquarePen, Sun, Users, X, type LucideIcon } from "lucide-react";
import AdminPreview, { type PreviewFrame } from "./admin/AdminPreview";
import { adminPreviewConcernSummary } from "./admin/adminFixtures";
import { adminNotificationActivity, adminNotificationDecisions } from "./admin/adminNotificationModel";
import type {AdminSection, AdminSectionFocus} from "./admin/types";
import { useRailTooltip } from "./RailTooltip";
import wordmark from "./assets/work-os-mark.png";
import TodayPreview from "./TodayPreview";
import "./styles/rail-preview.css";

const Tasks=lazy(()=>import("./TasksPreview"));
const Review=lazy(()=>import("./EodPreview"));
const Insights=lazy(()=>import("./InsightsPreview"));
const Preferences=lazy(()=>import("./SettingsPreview"));
const designs=["Index","Binding","Tabs"];
type Page=AdminSection|"day";
type Destination=[Page,string,LucideIcon];
const routes:Destination[]=[
  ["day","My Day",LayoutDashboard],["overview","Overview",LayoutDashboard],["people","People",Users],
  ["tasks","Tasks",ListChecks],["review","EOD Review",MessageSquareText],["payroll","Payroll",BriefcaseBusiness],
  ["insights","Insights",Gauge],["evidence","Evidence",Images],["settings","Settings",Settings],
];
const personal=[
  {title:"Your recap is ready",meta:"11:00 AM – 12:00 PM",tag:"Review",icon:Clock3,detail:"Worked on the active workday experience and checked the desktop layout. Review the sample recap before including it in your report."},
  {title:"A task is overdue",meta:"Review provider sync failures",tag:"Overdue",icon:ListChecks,detail:"The deadline has passed. Open the overdue list to inspect the remaining work."},
  {title:"EOD needs changes",meta:"Monday, August 24",tag:"Returned",icon:FileText,detail:"Your team lead asked for more detail about the handoff. Include the next step and who will follow up."},
  {title:"Otto has a new memory",meta:"Your preferred task order",tag:"Review",icon:Sparkles,detail:"You prefer to review overdue tasks before planning the rest of the day. This is a sample suggestion."},
  {title:"Finish your EOD draft",meta:"Friday, August 21",tag:"Draft",icon:FileText,detail:"You have an unfinished report for this workday. Open the sample composer to see the review flow."},
];
const concernBatch=adminPreviewConcernSummary("dense");
const concerns=concernBatch.counts.pending;
const options=new URLSearchParams(location.search);
function patchUrl(changes:Record<string,string|null>) {
  const url=new URL(location.href);
  for(const [key,val] of Object.entries(changes)) val===null?url.searchParams.delete(key):url.searchParams.set(key,val);
  history.replaceState(history.state,"",url);
}
export default function RailPreview(){
  return <AdminPreview frame={props=><Frame {...props}/>}/>;
}
function Frame({page,section,navigate,chat,overview}:PreviewFrame) {
  const canAdmin=!options.has("personal");
  const [admin,setAdmin]=useState(canAdmin&&options.has("admin"));
  const [employee,setEmployee]=useState<Page>("day");
  const [design,setDesign]=useState(Math.max(0,designs.findIndex(d=>d.toLowerCase()===options.get("style"))));
  const [compact,setCompact]=useState(options.has("compact"));
  const [dark,setDark]=useState(document.documentElement.dataset.theme==="dark");
  const [surface,setSurface]=useState(options.has("inbox")?"Notifications":"");
  const [team,setTeam]=useState(admin);
  const [unread,setUnread]=useState(()=>new Set(options.has("clear")?[]:[0,1,2,3]));
  const [filter,setFilter]=useState(false);
  const [ack,setAck]=useState(false);
  const decisions=adminNotificationDecisions(overview).filter(d=>!(concernBatch.pendingByKind.eod_missing && d.code==="eod_outstanding"));
  const teamCount=decisions.reduce((total,d)=>total+d.count,0)+(ack?0:concernBatch.unread);
  const activity=adminNotificationActivity(overview);
  const [detail,setDetail]=useState(0);
  const [message,setMessage]=useState("");
  const [sent,setSent]=useState("");
  const panel=useRef<HTMLDialogElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const tabs=useRef<HTMLDivElement>(null);
  const status=admin?"Admin mode":options.get("preview-state")?.startsWith("pre-shift")?"Off shift":"On shift";
  const counts:Partial<Record<Page,number>>=admin?{people:concerns,tasks:overview.counts.tasksOverdue,review:overview.counts.reportsPendingReview}:{tasks:4,review:2,settings:1};
  const items=routes.filter(([p])=>admin?p!=="day":["day","tasks","review","insights","settings"].includes(p));
  const current=admin?section:employee;
  const teamBadge=surface==="Notifications"?team:admin;
  const badge=teamBadge?teamCount:unread.size;
  const narrow=compact||design===2;
  const tip=useRailTooltip(compact&&!surface);
  function close(){panel.current?.close();setSurface("")}
  function open(next:string){
    if(next==="Notifications"){setTeam(admin);setFilter(false)}
    setSurface(next);
  }
  useEffect(()=>{
    if(!surface)return;
    const el=panel.current;
    if(!el?.open)el?.showModal();
    if(body.current)body.current.scrollTop=0;
    el?.querySelector<HTMLButtonElement>(".rp-close")?.focus({preventScroll:true});
  },[surface,detail]);

  function go(p:Page,asAdmin=admin,focus?:AdminSectionFocus){
    close();
    setAdmin(asAdmin);
    patchUrl({admin:asAdmin?"1":null,section:asAdmin?p:null,inbox:null,view:!asAdmin&&p==="tasks"&&focus?"overdue":null,"preview-eod":!asAdmin&&p==="review"?"structured":null});
    if(asAdmin&&p!=="day")navigate(p,focus);
    else setEmployee(p);
    window.scrollTo(0,0);
  }
  function changeDesign(i:number){
    setDesign(i);setCompact(false);patchUrl({style:designs[i].toLowerCase(),compact:null});
  }
  function resize(){
    if(design===2&&!compact)changeDesign(0);
    else {setCompact(!compact);patchUrl({compact:compact?null:"1"})}
  }
  useEffect(()=>{
    const toggle=(e:KeyboardEvent)=>{
      if ((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="b"&&!surface&&!window.matchMedia("(max-width:700px)").matches) {
        e.preventDefault();
        resize();
      }
    };
    window.addEventListener("keydown",toggle);
    return ()=>window.removeEventListener("keydown",toggle);
  });
  const switcher=canAdmin&&<button className="rp-item rp-switch" data-rail-hint={admin?"Employee view":"Admin view"} onClick={()=>go(admin?"day":"overview",!admin)} aria-label={admin?"Switch to employee":"Switch to admin"}><ArrowLeftRight/><span>{admin?"Employee view":"Admin view"}</span></button>;
  function link(label:string,Icon:LucideIcon,action:()=>void,count=0,active=false,kind="",short=label) {
    const description=kind==="rp-bell"?(teamBadge?"need attention":"unread")
      : label==="People"?"unresolved concerns"
      : label==="Tasks & Recaps"?"overdue"
      : label==="Tasks"?"open"
      : label==="EOD Review"?(admin?"awaiting review":"outstanding")
      : "memory to review";
    const hint=label+(count?" · "+count+" "+description:"");
    return <button key={label} className={"rp-item "+kind} data-rail-hint={hint} aria-label={hint} aria-current={active?"page":undefined} onClick={action}>
      <Icon/><span>{design===2&&!compact?short:label}</span>{count>0&&<b>{count>99?"99+":count}</b>}
    </button>;
  }
  function destination([p,label,Icon]:Destination){
    const title=admin&&p==="tasks"?"Tasks & Recaps":label;
    return link(title,Icon,()=>go(p),counts[p],p===current,p==="insights"?"rp-divider":"",p==="review"?"EOD":label)
  }
  const newChat=()=>{close();if(admin)chat();else{setSent("");setMessage("");open("New chat")}};
  const bell=link("Notifications",Bell,()=>open("Notifications"),badge,false,"rp-bell","Inbox");
  const settings=destination(items[items.length-1]);
  const nav=items.slice(0,-1).map(destination);
  function audience(next:boolean){setTeam(next);setFilter(false);if(body.current)body.current.scrollTop=0}
  function seen(i:number){
    setUnread(old=>{const copy=new Set(old);copy.delete(i);return copy});
  }
  const notices=personal.map(({title,meta,icon:Icon,tag},i)=>filter&&!unread.has(i)?null:
    <button key={title} className="rp-note" aria-label={(unread.has(i)?"Unread · ":"")+title+" · "+meta+" · "+tag} data-new={unread.has(i)} onClick={()=>{seen(i);setDetail(i);open("Reminder")}}>
      <i><Icon/></i><span><strong>{title}</strong><small>{meta}</small></span><em data-tag={tag}>{tag}</em><ChevronRight/>
    </button>);
  const iconFor=(p:AdminSection)=>routes.find(r=>r[0]===p)?.[2]??Users;
  const header=surface==="Reminder"?personal[detail].title:surface;
  const tools=<div className="rp-styles" role="group" aria-label="Sidebar design">
    {designs.map((d,i)=><button key={d} aria-pressed={design===i} onClick={()=>changeDesign(i)}>{d}</button>)}
    <button aria-label="Dark theme" aria-pressed={dark} onClick={()=>{document.documentElement.dataset.theme=dark?"light":"dark";setDark(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
  </div>;
  const employeePage:Partial<Record<Page,ReactNode>>={day:<TodayPreview/>,tasks:<Tasks key={new URLSearchParams(location.search).get("view")}/>,review:<Review/>,insights:<Insights/>,settings:<Preferences/>};
  return <div className="rp" data-design={design} data-slim={compact} data-icons={narrow} data-admin={admin} data-off={status==="Off shift"}>
    <aside className="rp-rail" aria-label="Workspace sidebar" {...tip.handlers} onClick={e=>{if(compact&&!(e.target as Element).closest("button"))resize()}}>
      <header>
        <button className="rp-brand" aria-label={narrow?"Expand sidebar":"Workspace menu"} onClick={()=>narrow?resize():open("Workspace")}>
          <img src={wordmark} alt=""/><strong>Work OS</strong><ChevronDown/>
        </button>
        <button className="rp-resize" aria-label="Collapse sidebar" onClick={resize}><PanelLeftClose/></button>
      </header>
      {link("New chat",SquarePen,newChat,0,false,"rp-chat","Chat")}
      <nav aria-label={admin?"Administration":"Work OS"}>{nav}</nav>
      <div className="rp-bottom">{bell}{settings}{switcher}</div>
      <button className="rp-identity" data-rail-hint={status} aria-label={"Workspace menu · "+status} onClick={()=>open("Workspace")}>
        <i>DZ</i><span><strong>David Zahemen</strong><small><u/>{status}</small></span><ChevronDown/>
      </button>
    </aside>{tip.tooltip}
    <div className="rp-stage">
      <div className="rp-strip">
        <span className="rp-state"><i/>{admin?"Administration":"Employee"}<small>Sample workspace</small></span>{tools}</div>
      <div className="rp-content"><Suspense fallback={<p>Opening workspace…</p>}>{admin?page:employeePage[employee]}</Suspense></div>
    </div>
    <nav className="rp-mobile" aria-label="Mobile navigation">{nav.slice(0,3)}{bell}{link("More",Menu,()=>open("Workspace"))}</nav>
    <dialog ref={panel} className="rp-panel" data-panel={surface} aria-labelledby="rp-heading" onClose={()=>{if(!panel.current?.open)setSurface("")}} onClick={e=>{if(e.target===panel.current)close()}}>
      <article>
        <header>{surface==="Reminder"&&<button aria-label="Back to notifications" onClick={()=>setSurface("Notifications")}><ArrowLeft/></button>}<h2 id="rp-heading">{header}</h2><button className="rp-close" aria-label="Close" onClick={close}><X/></button></header>
        {surface==="Notifications"&&canAdmin&&<div className="rp-tabs" role="tablist" aria-label="Notification audience" ref={tabs} onKeyDown={e=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
          e.preventDefault();const next=e.key==="Home"?false:e.key==="End"?true:!team;audience(next);tabs.current?.querySelectorAll("button")[+next].focus();
        }}>{["Employee","Admin"].map((t,i)=><button role="tab" key={t} aria-selected={team===!!i} tabIndex={team===!!i?0:-1} onClick={()=>audience(!!i)}>{t} <b>{i?teamCount:unread.size}</b></button>)}</div>}
        <div className="rp-scroll" ref={body}>
          {surface==="Workspace"&&<>
            <div className="rp-person"><i>DZ</i><span>David Zahemen<small>{status} · Sample workspace</small></span></div>
            {switcher}<div className="rp-all">{nav}{settings}</div>
            {link("New chat",SquarePen,newChat)}
            {link("Notifications",Bell,()=>open("Notifications"),badge)}
            <div className="rp-mobile-tools">{tools}</div>
          </>}
          {surface==="Notifications"&&(team?<>
            <div className="rp-summary"><ShieldCheck/><strong>{teamCount} need attention</strong><small>{overview.counts.onShift} on shift · {overview.counts.recapsToday} recaps today</small></div>
            {!ack&&<div className="rp-concerns"><strong>{concerns} unresolved employee concerns</strong><div><button onClick={()=>{setAck(true);go("people",true,{peopleView:"concerns"})}}>View concerns <ArrowUpRight/></button><button onClick={()=>setAck(true)}>Dismiss</button></div></div>}
            <h3>Needs your decision</h3>
            {decisions.map(d=>{const Icon=iconFor(d.section);return <button key={d.id} className="rp-note" onClick={()=>go(d.section,true,d.focus)}><i><Icon/></i><span><strong>{d.title}</strong><small>{d.meta}</small></span><ArrowUpRight/></button>})}
            <h3>Recent team activity</h3>
            {activity.map(a=><button key={a.id} className="rp-note" onClick={()=>go(a.section,true,a.focus)}><span><strong>{a.title}</strong><small>{a.meta}</small></span><small>{a.time}</small><ArrowUpRight/></button>)}
            <button className="rp-action" onClick={()=>go("overview",true)}>Open overview <ArrowRight/></button>
          </>:<>
            <div className="rp-summary"><Bell/><strong>{unread.size?unread.size+" unread":"All caught up"}</strong><small>{personal.length} reminders still open</small></div>
            <div className="rp-filters"><button aria-pressed={!filter} onClick={()=>setFilter(false)}>All</button><button aria-pressed={filter} onClick={()=>setFilter(true)}>Unread</button><button disabled={!unread.size} onClick={()=>setUnread(new Set())}><CheckCheck/>Mark all read</button></div>
            {notices}
            {filter&&!unread.size&&<p>No unread notifications. Choose All to see pending reminders.</p>}
          </>)}
          {surface==="Reminder"&&<><small>{personal[detail].meta}</small><p>{personal[detail].detail}</p>
            <button className="rp-action" onClick={()=>go(detail===1?"tasks":detail===3?"settings":"review",false,detail===1?{}:undefined)}>{detail===1?"Open overdue tasks":detail===3?"Open settings":"Open EOD preview"}<ArrowRight/></button>
            <button onClick={()=>{setUnread(old=>new Set([...old,detail]));setSurface("Notifications")}}>Mark unread</button></>}
          {surface==="New chat"&&<form onSubmit={e=>{e.preventDefault();setSent(message);setMessage("")}}>
            <p>Preview only. Messages stay on this page.</p>{sent&&<blockquote>{sent}</blockquote>}
            <textarea value={message} aria-label="Message Otto" placeholder="Ask Otto…" onChange={e=>setMessage(e.target.value)}/>
            <button className="rp-action" disabled={!message.trim()}>Preview message <ArrowRight/></button>
          </form>}
        </div>
      </article>
    </dialog>
  </div>;
}
