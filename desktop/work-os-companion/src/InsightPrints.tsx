import type { CSSProperties } from "react";
import { fmt, short, value, type Sample } from "./insightPrintData";

export function Seal({percent}:{percent:number|null}) {
  return <div className="ip-seal"><svg viewBox="-105 -105 210 210" aria-hidden="true">
    {Array.from({length:72},(_,i)=><ellipse key={i} transform={`rotate(${5*i})`} cx="26" cy="0" rx="71" ry="40" fill="none" stroke="currentColor" strokeWidth="1.05"/>)}
    <circle r="62" fill="var(--stock)" stroke="currentColor" strokeWidth="1.5"/>
    <circle r="56" fill="none" stroke="currentColor" pathLength="100" strokeDasharray={(percent??0)+" 100"} strokeWidth="4" transform="rotate(-90)"/>
  </svg><b>{percent===null?"—":<>{percent}<sup>%</sup></>}</b></div>;
}

type PlotProps = {days:Sample[]; metric:number; selected:number; select:(i:number)=>void; edition:number};
const polar = (angle:number,r:number) => [180+r*Math.sin(angle),180-r*Math.cos(angle)];
function arc(a:number,b:number,r:number) {
  return "M"+polar(a,r).join(" ")+" A"+r+" "+r+" 0 0 1 "+polar(b,r).join(" ");
}
export function Plot({days,metric,selected,select,edition}:PlotProps) {
  const peak=Math.max(1,...days.map(d=>d.numbers[metric]));
  const dense = days.length>7;
  const orbit = edition===1;
  const studio = edition===2;
  const span=2*Math.PI/days.length;
  return <div className={"ip-plot"+(dense?" many":"")} role="group" aria-label="Select a day" onKeyDown={e=>{
    const move=({ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1} as Record<string,number>)[e.key];
    if(!move && e.key!=="Home" && e.key!=="End")return;
    e.preventDefault();
    const to=e.key==="Home"?0:e.key==="End"?days.length-1:(selected+move+days.length)%days.length;
    select(to);
    e.currentTarget.querySelectorAll("button")[to]?.focus();
  }}>
    {orbit && <svg viewBox="0 0 360 360" aria-hidden="true">
      {Array.from({length:120},(_,i)=><path key={i} d={`M180 14v${i%5===0?6:2}`} transform={`rotate(${i*3} 180 180)`} stroke="currentColor" opacity=".7"/>)}
      {[65,88,111,134].map(r=><circle key={r} cx="180" cy="180" r={r} fill="none" stroke="currentColor" opacity=".3" strokeDasharray="1 3"/>)}
      {days.map((d,i)=>{
        const center=span*i;
        const start=center-span*.43,end=center+span*.43;
        const height=d.numbers[metric]/peak*72;
        const color=selected===i?"var(--lime)":"#fffdf1";
        return <g key={i} onClick={()=>select(i)} stroke={color} fill="none">
          {Array.from({length:Math.round(height/4)},(_,j)=><path key={j} d={arc(start,end,65+j*4)} strokeWidth={selected===i?3.65:2.4}/>)}
          <path d={arc(start,end,64+height)} strokeWidth="2"/>
          <path className="ip-hit" d={arc(start,end,102)} stroke="transparent" strokeWidth="88"/>
        </g>;
      })}
    </svg>}
    {days.map((d,i)=>{
      const n=d.numbers[metric], active=selected===i;
      const [x,y]=polar(span*i,149);
      const label=dense?d.date.getUTCDate():fmt(d.date,{weekday:"short"});
      return <button key={i} tabIndex={active?0:-1} aria-label={short(d.date)+", "+value(n,metric)} aria-pressed={active} onClick={()=>select(i)}
        style={orbit?{left:x/3.6+"%",top:y/3.6+"%"}:{"--pct":n/peak*100+"%"} as CSSProperties}>
        {!orbit && <span className="ip-column">
          {!dense && <b>{metric===1?(n/60).toFixed(1)+"h":n}</b>}
          <i>{studio && Array.from({length:22},(_,j)=><em key={j} data-lit={j<Math.round(n/peak*22)}/>)}</i>
        </span>}
        <span className="ip-day">{dense&&!orbit&&!active&&(i%5!==0||Math.abs(i-selected)<3)?"":label}</span>
      </button>;
    })}
  </div>;
}

export function Vinyl({active,choose}:{active:number;choose:(track:number)=>void}) {
  return <svg className="ip-vinyl" viewBox="-105 -105 210 210" aria-hidden="true">
    <defs><linearGradient id="ip-gloss" x1="0" y1="0" x2="1" y2="1">{["#10120e","#494b44","#151712","#0e0f0c","#484b42","#141610"].map((c,i)=><stop key={i} offset={i/5} stopColor={c}/>)}</linearGradient></defs>
    <circle r="102" fill="url(#ip-gloss)" stroke="#0e0f0c"/>
    {Array.from({length:33},(_,i)=><circle key={i} r={39+i*1.88} stroke={Math.floor(i/8.25)===active?"#d6ff68":"#999990"} strokeWidth=".8" opacity={Math.floor(i/8.25)===active?".94":".59"} fill="none"/>)}
    {[0,1,2,3].map(i=><circle className="ip-hit" key={i} r={46+i*15.5} fill="none" stroke="transparent" strokeWidth="15.5" onClick={()=>choose(i)}/>)}
    <circle r="36" fill="var(--lime)"/><circle r="31" fill="none" stroke="#171912" strokeWidth=".7"/>
    <path d="M-26 -4H26M-26 4H26" stroke="#171912" strokeWidth="1"/>
    <circle r="5" stroke="#171912" strokeWidth="3" fill="#fffdef"/>
    <text y="-10" fill="#171912" textAnchor="middle" fontWeight="800" fontSize="10">WORK OS</text>
    <text y="18" fill="#171912" textAnchor="middle" fontSize="8">SIDE 0{active+1}</text>
      <g className="ip-arm" style={{transform:"rotate("+(-active*6)+"deg)"}}>
      <path d="M90 -87L70 -8L41 33" stroke="#12130f" strokeWidth="7" fill="none"/>
      <path d="M90 -87L70 -8L41 33" stroke="#f9f8ef" strokeWidth="3.2" fill="none"/>
      <rect x="33" y="21" width="14" height="26" rx="3" fill="var(--lime)" stroke="#111" transform="rotate(38 40 33)"/>
    </g>
    <circle cx="90" cy="-87" r="11" fill="#eeeede" stroke="#141512" strokeWidth="2"/><circle cx="90" cy="-87" r="5" fill="#555650"/>
  </svg>;
}
