import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Moon, RotateCcw, Search, Sun, X } from "lucide-react";
import { PEOPLE } from "./adminFixtures";
import { MemberFace, PortraitArt } from "./MemberPortrait";
import { features, palettes, readPortrait, starterPortrait, type MemberPortrait } from "./portraitOptions";
import "./portrait-studio.css";

const examples: Partial<MemberPortrait>[] = [
  {}, {skin:"sand",hair:"Sweep",glasses:"Round",shirt:"charcoal",paper:"apricot",earrings:"None"},
  {skin:"peach",hair:"Long",ink:"brown",shirt:"cream",paper:"lilac"},
  {hair:"Crop",beard:"Full",glasses:"Round",earrings:"None",paper:"sky"},
  {skin:"honey",hair:"Bun",glasses:"Round",shirt:"charcoal",paper:"butter"},
  {skin:"caramel",hair:"Sweep",beard:"Full",shirt:"cream",earrings:"None",paper:"mint"},
  {skin:"sand",hair:"Bob",glasses:"Round",paper:"pink"},
];
const members = PEOPLE.map((person, i) => ({...person, initial: examples[i] ? {...starterPortrait,...examples[i]} : null}));
type Member = typeof members[number];
type Art = MemberPortrait | null;
const storageKey = (id:string) => "work-os:portrait-study:v1:" + id;
function loadMember(person: Member): Art {
  try {
    const raw = localStorage.getItem(storageKey(person.id));
    return raw === null ? person.initial : readPortrait(JSON.parse(raw));
  } catch { return person.initial; }
}
const sections = {
  Hair:["hair","ink","beard"],
  Face:["skin","face","smile"],
  Accessories:["glasses","earrings"],
  Colors:["shirt","paper"],
} as const;
type Section = keyof typeof sections;
const labels:Record<keyof MemberPortrait,string> = {
  hair:"Hairstyle", ink:"Hair color", beard:"Facial hair", face:"Face shape", smile:"Expression",
  glasses:"Eyewear", earrings:"Earrings", shirt:"Shirt", paper:"Background", skin:"Skin tone",
};
const capitalize = (s:string) => s.charAt(0).toUpperCase()+s.slice(1);

function Choices({field, value, change}: {field:keyof MemberPortrait; value:MemberPortrait; change:(v:MemberPortrait)=>void}) {
  const colors: Record<string,string> | undefined = palettes[field as keyof typeof palettes];
  const choices = colors ? Object.keys(colors) : features[field as keyof typeof features];
  return <fieldset className={"mp-options mp-"+field}>
    <legend>{labels[field]} {colors && <span> · {capitalize(value[field])}</span>}</legend>
    <div>{choices.map(choice=>{
      const sample = {...value,[field]:choice};
      return <button key={choice} className={colors?"mp-color":field==="hair"?"mp-cut":"mp-chip"}
        aria-pressed={value[field]===choice} aria-label={capitalize(choice)} title={capitalize(choice)}
        onClick={()=>change(sample)}>
        {colors ? <span style={{background:colors[choice]}}/> : field==="hair" ?
          <><PortraitArt value={{...sample,glasses:"None",earrings:"None",beard:"None"}}/>{choice}</> : choice}
      </button>;
    })}</div>
  </fieldset>;
}

export function PortraitStudio() {
  const [saved,setSaved] = useState<Record<string,Art>>(()=>Object.fromEntries(members.map(p=>[p.id,loadMember(p)])));
  const [edits,setEdits] = useState<Record<string,Art>>({});
  const [current,setCurrent] = useState<Member>(members[0]);
  const [query,setQuery] = useState("");
  const [tab,setTab] = useState<Section>("Hair");
  const [index,setIndex] = useState(false);
  const [message,setMessage] = useState("");
  const [dark,setDark] = useState(()=>new URLSearchParams(location.search).get("theme")==="dark");
  const {id,name,role} = current;
  const draft = id in edits ? edits[id] : saved[id];
  const dirty = (key:string) => key in edits && JSON.stringify(edits[key]) !== JSON.stringify(saved[key]);
  const filtered = members.filter(p=>(p.name+" "+p.role).toLowerCase().includes(query.trim().toLowerCase()));
  const position = filtered.indexOf(current);
  function select(person:Member) {
    setCurrent(person);setMessage("");
  }
  function change(next:Art) {
    setEdits(old=>({...old,[id]:next}));setMessage("");
  }
  function save() {
    try {
      localStorage.setItem(storageKey(id),JSON.stringify(draft));
      setSaved(old=>({...old,[id]:draft}));
      setMessage("Saved in this browser");
    } catch { setMessage("Browser storage unavailable. Changes are unsaved."); }
  }
  return <section className="mp" aria-label="Member portraits">
    <div className="mp-heading"><h2>Members</h2><span>Portrait studio</span>
      <button aria-label="Dark theme" aria-pressed={dark} onClick={()=>{
        const url=new URL(location.href);
        url.searchParams.set("theme",dark?"light":"dark");
        history.replaceState(history.state,"",url);
        document.documentElement.dataset.theme=dark?"light":"dark";setDark(!dark);
      }}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
    </div>
    <div className="mp-grid">
      <aside>
        <label><Search size={16}/><input type="search" aria-label="Find a member" placeholder="Find a member" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <div className="mp-list">{filtered.map(p=><button key={p.id} id={"mp-"+p.id} aria-pressed={id===p.id} onClick={()=>select(p)}>
          <MemberFace name={p.name} portrait={saved[p.id]} size={42}/>
          <span>{p.name}<small>{dirty(p.id)?"Unsaved changes":p.role}</small></span>
          {id===p.id && <ChevronRight size={16}/>}
        </button>)}
        {!filtered.length && <button onClick={()=>setQuery("")}>No matches · Clear search <X size={14}/></button>}</div>
      </aside>
      <article>
        <header><b>Member portrait</b>
          <div role="group" aria-label="Preview format">{["Pass","Index"].map((s,i)=>
            <button key={s} aria-pressed={index===!!i} onClick={()=>setIndex(!!i)}>{s}</button>)}</div>
        </header>
        <div className={"mp-cover"+(index?" mp-wide":"")} style={{background:draft?palettes.paper[draft.paper]:"#e2dfd7"}}>
          <svg className="mp-lines" aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice">
            {Array.from({length:25},(_,i)=><ellipse key={i} cx="200" cy="146" rx="266" ry="76" transform={`rotate(${i*2-31} 200 146)`}/>)}
          </svg>
          <div className="mp-print">{draft?<PortraitArt value={draft}/>:<MemberFace name={name} portrait={null} size={120}/>}</div>
          {!index && <><span className="mp-num">Nº 0{members.indexOf(current)+1}</span><span className="mp-code"/></>}
          {index && <div className="mp-caption"><b>{name}</b><span>{role}</span></div>}
        </div>
        <div className="mp-who">
          <MemberFace name={name} portrait={draft} size={40}/>
          <div><b>{name}</b><small>{role}</small></div>
          {[-1,1].map(n=><button disabled={(filtered.length<2 && position>=0) || !filtered.length} key={n}
            aria-label={n===1?"Next member":"Previous member"}
            onClick={()=>{const p=filtered[position<0?0:(position+n+filtered.length)%filtered.length];select(p);
              const row=document.getElementById("mp-"+p.id);
              const list=row?.parentElement;
              if (row && list && list.scrollWidth > list.clientWidth) {
                const target=row.getBoundingClientRect(), bounds=list.getBoundingClientRect();
                list.scrollLeft += Math.min(0,target.left-bounds.left) + Math.max(0,target.right-bounds.right);
              }}}>
            {n===1?<ChevronRight size={18}/>:<ChevronLeft size={18}/>}</button>)}
        </div>
        {draft ? <>
          <nav aria-label="Customize portrait">{(Object.keys(sections) as Section[]).map(key=>
            <button key={key} aria-pressed={key===tab} onClick={()=>setTab(key)}>{key}</button>)}</nav>
          <div className="mp-fields">{sections[tab].map(field=><Choices key={field} field={field} value={draft} change={change}/>)}</div>
        </> : <div className="mp-empty"><b>Using initials</b><button onClick={()=>change(saved[id]??starterPortrait)}>Customize portrait</button></div>}
        <footer>
          {draft && <button onClick={()=>change(null)}>Use initials</button>}
          <button disabled={!dirty(id)} onClick={()=>change(saved[id])}><RotateCcw size={15}/> Revert</button>
          <button className="mp-save" disabled={!dirty(id)} onClick={save}><Check size={17}/> Save preview</button>
        </footer>
      </article>
    </div>
    <div className="mp-note" role="status">{message||"Sample members · Changes stay in this browser"}</div>
  </section>;
}
