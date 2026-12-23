import { useId } from "react";
import { Moon, Sun } from "lucide-react";
import { Portrait, papers } from "./PaperAdminArt";

export const studies = ["Postroom","Daybook","Proof"] as const;
export type Study = typeof studies[number];

export function reviewStudy() {
  if (typeof window === "undefined") return;
  const style = new URLSearchParams(location.search).get("edition");
  return studies.find(item=>item.toLowerCase()===style);
}

export function ReviewSwitch({study, select, dark, setDark}:{
  study:Study; select:(s:Study)=>void; dark:boolean; setDark:(d:boolean)=>void;
}) {
  function update(next:Study,night:boolean) {
    const url=new URL(location.href);
    url.searchParams.set("edition",next.toLowerCase());
    url.searchParams.set("theme",night?"dark":"light");
    history.replaceState(history.state,"",url);
    document.documentElement.dataset.theme=night?"dark":"light";
    setDark(night);
    select(next);
  }
  return <div className="rp-switch">
    <div role="group" aria-label="Review prototypes">{studies.map(s=>
      <button key={s} type="button" aria-pressed={study===s} onClick={()=>update(s,dark)}>{s}</button>)}</div>
    <button aria-label="Dark theme" type="button" aria-pressed={dark} onClick={()=>update(study,!dark)}>
      {dark?<Sun size={18}/>:<Moon size={18}/>}
    </button>
  </div>;
}

export function FacePrint({id}:{id?:string|null}) {
  const index=Number(id?.split("-")[1])-1;
  if (!papers[index]) return <span className="rp-face" aria-hidden>?</span>;
  return <span className="rp-face" aria-hidden style={{background:papers[index]}}><Portrait index={index}/></span>;
}

export function MailPrint(){
  const hatch=useId();
  return <svg className="rp-mail" viewBox="0 0 190 148" aria-hidden>
    <defs><pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V4" stroke="#171913" strokeWidth="2"/></pattern></defs>
    <ellipse cx="93" cy="131" rx="82" ry="10" fill={`url(#${hatch})`}/>
    <g stroke="#191b15" strokeLinejoin="round" strokeWidth="2.8" fill="#fffef6" strokeLinecap="round">
      <path d="M99 98h20v34H99Z" fill="#ff7447"/>
      <path d="M72 31H139Q172 32 172 68V109H42V62Q42 34 72 31Z" fill="#354cec"/>
      <path d="M40 109V64Q40 32 73 32Q104 32 104 65V109Z"/>
      <path d="M46 104V65Q46 39 73 39Q98 39 98 65V104Z" fill="#191b15"/>
      <path d="M118 74V9H157V26H125V74Z" fill="#ff7041"/>
      <circle cx="121" cy="74" r="7"/>
      <path d="M40 108H103L75 131H13Z" fill="#334be6"/>
      <path d="M8 81L31 60H83L95 96L73 116H18Z" fill="#ff7041"/>
      <g transform="rotate(-10 50 90)">
        <rect x="13" y="63" width="74" height="49" rx="3"/>
        <path d="M15 111L44 84H57L85 111M14 65L50 94L86 65"/>
      </g>
      <path d="M23 17v29M9 31h28M14 21l19 20M14 42l19-21M173 12v18m-9-9h18" fill="none"/>
      <path d="M135 95h26M143 88h18" stroke="#fffef6"/>
    </g>
  </svg>;
}

export function DayPrint({date}:{date:string}){
  const d=new Date(date+"T12:00:00Z");
  return <svg className="rp-calendar" viewBox="0 0 148 130" aria-hidden>
    <g transform="rotate(-9 69 68)" stroke="#191b15" strokeWidth="2.5" strokeLinejoin="round" fill="#fffef7">
      <path d="M24 22h94l15 95H36Z" fill="#191b15"/>
      <path d="M22 22h95l-11 95H11Z"/>
      <path d="M23 15h95l-11 95H12Z"/>
      <path d="M23 15h95l-3 27H20Z" fill="#ff7044"/>
      {[33,51,69,87,105].map(x=><rect key={x} x={x} y="6" width="7" height="20" rx="4"/>)}
      <text x="63" y="94" fontSize="58" fontWeight="760" letterSpacing="-4" textAnchor="middle" stroke="none" fill="#191b15">{d.getUTCDate()}</text>
    </g>
    <g transform="rotate(24 110 80)" stroke="#191b15" strokeWidth="2" strokeLinejoin="round">
      <path fill="#d4fc69" d="M100 31h17v75l-8 16-9-16Z"/>
      <path fill="#fffef7" d="M100 106h17l-8 16Z M100 42h17v6h-17Z"/>
      <path d="M108 49v57M106 116h6"/>
    </g>
  </svg>;
}

export function ProofPrint(){
  return <svg className="rp-proof-print" viewBox="0 0 180 110" aria-hidden>
    <g stroke="#191b15" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="#fffef7">
      <g transform="rotate(-13 72 56)">
        <rect x="24" y="17" width="85" height="85" rx="5" fill="#ff7444"/>
        <rect x="28" y="11" width="85" height="85" rx="5"/>
        <path d="M41 26h56M41 38h44M41 50h52M41 62h43M41 74h51"/>
      </g>
      <path d="M114 61l36 24-9 14-37-29Z" fill="#ff7444"/>
      <circle cx="92" cy="45" r="34" fill="#191b15"/><circle cx="94" cy="42" r="34" fill="#d4fc69"/>
      <circle cx="94" cy="42" r="27"/>
      <path d="M77 37h34M77 49h34" strokeWidth="5" stroke="#334be5"/>
      <path d="M149 12v29m-14-14h28M139 17l20 20m-20 0 20-20" stroke="#fffef7"/>
    </g>
  </svg>;
}
