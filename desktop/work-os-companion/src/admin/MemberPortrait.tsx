import { palettes, readPortrait, type MemberPortrait } from "./portraitOptions";
import { Avatar } from "./ui";

const hairlines = {
  Curls:"M31 54Q15 7 58 9Q103 3 89 53Q77 48 67 25Q58 40 34 42Z",
  Crop:"M30 53V28Q31 11 55 11H66Q91 11 90 28V51L82 33Q59 29 38 33Z",
  Sweep:"M31 53Q20 35 28 17L38 21Q64 -5 93 17L88 20Q99 28 87 52L81 32Q53 42 38 32Z",
  Bob:"M31 53Q16 9 60 9Q101 9 89 53L82 36H62L58 28L55 36H36Z",
  Long:"M30 55Q18 11 59 8Q102 7 90 55Q70 39 62 23Q53 41 30 55Z",
  Bun:"M31 53Q14 18 45 16Q78 -5 92 26L87 53L79 32Q51 48 37 31Z",
  Coils:"M30 48Q17 42 26 30Q23 17 38 18Q41 6 55 12Q66 1 75 13Q90 9 92 25Q105 40 87 46L83 34Q77 42 66 34Q60 43 47 35Q39 44 33 37Z",
  Bald:"",
};
const jaw = {Oval:"Q40 82 61 82Q81 82 86 64", Square:"L39 77Q60 88 81 77L86 64", Round:"C34 91 86 91 86 64"};

export function PortraitArt({value:v}: {value: MemberPortrait}) {
  const skin = palettes.skin[v.skin], hair = palettes.ink[v.ink], dark = "#1b1c17";
  const glasses = v.glasses !== "None";
  return <svg viewBox="0 0 120 116" aria-hidden="true" style={{width:"100%",display:"block"}}>
    <g fill={hair}>
      {["Long","Bob","Curls"].includes(v.hair) && <path d={v.hair === "Bob" ? "M19 71Q13 8 60 8Q106 8 101 71Z" : "M20 99Q9 7 60 7Q108 7 103 99Z"}/>}
      {v.hair === "Curls" && Array.from({length:11},(_,i)=><circle key={i} r="17" cx={60+31*Math.cos(i*.57)} cy={48+28*Math.sin(i*.57)}/>)}
      {v.hair === "Bun" && <circle cx="75" cy="17" r="16"/>}
    </g>
    <path fill={palettes.shirt[v.shirt]} d="M5 118Q6 92 46 84H74Q114 91 115 118Z"/>
    <path d="M40 87Q60 111 80 87" fill="none" stroke={v.shirt==="cream"?dark:"#fffdeb"} strokeWidth="3"/>
    <path fill={skin} stroke={dark} strokeWidth="1.8" d="M48 72V85Q60 100 72 85V72"/>
    <path fill={dark} d="M48 71H73V79L48 85Z"/>
    <g transform="rotate(-5 60 51)">
      <path fill={skin} stroke={dark} strokeWidth="1.8" d={"M32 48C17 38 19 66 34 64"+jaw[v.face]+"C102 64 101 39 88 48V38Q86 15 60 15Q32 15 32 43Z"}/>
      {v.hair !== "Bald" && <path fill={hair} d={hairlines[v.hair]}/>}
      {v.beard === "Full" && <path fill={hair} d="M33 51Q38 69 50 65Q60 59 70 65Q81 70 87 51Q86 84 60 84Q33 82 33 51"/>}
      {v.beard === "Moustache" && <path fill={hair} d="M46 66Q60 56 74 66Q67 68 60 65Q53 68 46 66"/>}
      {v.beard === "Goatee" && <path fill={hair} d="M48 72Q60 81 72 72L70 81Q60 90 50 81Z"/>}
      <g fill="none" stroke={dark} strokeWidth="2" strokeLinecap="round">
        <path d="M41 45q5 -3 10 -1M68 44q6 -3 11 1M60 53l-3 7 5 1"/>
        <path d="M46 52v2M74 52v2" strokeWidth="4"/>
        <path d={v.smile==="Smile"?"M52 69q8 7 16 -1":v.smile==="Grin"?"M51 68Q60 82 69 68Z":"M55 70h10"}
          stroke={(v.beard==="Full" ? ["black","espresso","brown","plum"].includes(v.ink) : ["walnut","chestnut"].includes(v.skin))?"#fff9ed":dark}
          fill={v.smile==="Grin"?"white":"none"}/>
        {glasses && <path d="M57 54h6M35 52l-6 -3m56 3 6 -3"/>}
        {[0,1].map(i=><g key={i} transform={"translate("+(i?74:46)+" 54)"}>
          {v.glasses==="Round" && <circle r="11"/>}
          {(v.glasses==="Square" || v.glasses==="Sun") && <rect x="-11" y="-8" width="22" height="16" rx="5" fill={v.glasses==="Sun"?dark:"none"}/>}
          <g stroke="#ffdb58" transform={"translate("+(i?17:-17)+" 8)"}>
            {v.earrings==="Studs" && <circle r="1.7" fill="white"/>}
            {v.earrings==="Hoops" && <circle cy="5" r="5" strokeWidth="3"/>}
            {v.earrings==="Drops" && <path d="M0 0v7" strokeWidth="4"/>}
          </g>
        </g>)}
      </g>
    </g>
  </svg>;
}

export function MemberFace({portrait,name,size=36}:{portrait:unknown;name:string;size?:number}) {
  const value = readPortrait(portrait);
  if (!value) return <Avatar name={name} size={size}/>;
  return <span style={{display:"flex",alignItems:"end",overflow:"hidden",borderRadius:"50%",flex:"none",width:size,height:size,background:palettes.paper[value.paper]}}>
    <PortraitArt value={value}/>
  </span>;
}
