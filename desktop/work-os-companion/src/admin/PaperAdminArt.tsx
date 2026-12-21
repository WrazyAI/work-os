import { useId } from "react";

// A two-colour print of the inbox. The tab follows the selected queue.
export function InboxPrint({index}:{index:number}) {
  const hatch=useId();
  return <svg className="pa-print" viewBox="0 0 308 237" aria-hidden="true">
    <defs><pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V4" stroke="#181a14" strokeWidth="2"/></pattern></defs>
    <ellipse fill={`url(#${hatch})`} cx="157" cy="207" rx="132" ry="17"/>
    <g stroke="#161913" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#161913" d="M57 191 31 60Q30 53 37 53H102L121 70H223Q232 70 234 81L256 199Z"/>
      <path fill="#fffef4" d="M52 171 58 46 191 27 212 177Z"/>
      <g transform="rotate(9 153 110)">
        <path fill="#fffef4" d="M83 16H187L217 45V171H83Z"/>
        <path fill="#d2fa63" d="M187 16V45H217Z"/>
        <path d="M99 36h39m-39 9h26m-26 17h99m-99 10h86m-86 10h91" fill="none"/>
      </g>
      <path fill="#364fe8" d="M53 188 46 79H112L125 91H245L238 188Z"/>
      <path fill="#fffef4" d="M62 200 77 93H152L163 80H266L237 200Z"/>
      <path fill="#fffef4" d="M58 202 81 103H143L157 91H273L243 202Z"/>
      <path fill="#fffef4" d="M58 205 85 112H131L145 101H281L251 205Z"/>
      <path fill="#fffef4" d="M54 204 82 125Q84 119 91 119H150L163 108H281Q290 108 287 117L258 199Q256 207 246 207H59Q54 207 54 204Z"/>
      <path fill={`url(#${hatch})`} stroke="none" d="M55 202 38 77 61 107 78 126Z"/>
      <g transform="translate(112 138) skewX(-19)">
        <rect width="102" height="38" rx="4" fill="#d2fa63"/><path d="M10 11v16m6 -16v16m4 -16v16m8 -16v16m4 -16v16m5 -16v16m8 -16v16m6 -16v16" strokeWidth="3"/>
        <text x="64" y="27" fontSize="21" fontWeight="800" fill="#161913" stroke="none">0{index+1}</text>
      </g>
      <g transform="translate(243 59) rotate(12)">
        <path fill="#364fe8" d={Array.from({length:40},(_,i)=>{const r=i%2?33:40;return (i?"L":"M")+Math.cos(i*Math.PI/20)*r+" "+Math.sin(i*Math.PI/20)*r}).join("")+"Z"}/>
        <path d={["M0 -17V5M0 17v.2","M-16 -1l11 11 22 -23","M-14 0H14M0 -14V14","M-13 12 12 -13M-10 -13h22V9"][index]} stroke="white" strokeWidth="7" fill="none"/>
      </g>
      <path d="M13 125H33M21 97l10 8M8 154l20 -8M278 178l13 4M270 194l10 10" fill="none"/>
    </g>
  </svg>;
}

const inks=["#8e472d","#f1ae78","#efb68d","#87442a","#d38b60","#cb8153","#edaa80","#efb991"];
export const papers=["#d6fc72","#ffd2bd","#dad8ff","#a7dafa","#ffe39b","#c9e9c4","#fbc2cb","#e2dfd7"];
export function Portrait({index:i}:{index:number}) {
  const skin=inks[i], dark="#1c1c18", hair=i===7?"#bb692a":i===2?"#763524":dark;
  const long=[0,2,4,6].includes(i);
  return <svg viewBox="0 0 120 116" aria-hidden="true" className="pa-face">
    <g fill={hair}>
      {long && <path d="M23 95Q13 76 23 51Q17 7 61 7Q100 7 98 49L104 92Z"/>}
      {i===0 && Array.from({length:11},(_,j)=><circle key={j} r="17" cx={60+31*Math.cos(j*.57)} cy={48+28*Math.sin(j*.57)}/>)}
      {i===4 && <circle cx="75" cy="18" r="17"/>}
      {i===3 && <rect x="29" y="11" width="62" height="45" rx="20"/>}
    </g>
    <path fill={i%3===1?dark:i===2?"#faf9ef":"#354ce1"} d="M5 118Q6 92 46 84H74Q114 91 115 118Z"/>
    <path fill={skin} stroke={dark} strokeWidth="1.8" d="M48 72V85Q60 100 72 85V72"/>
    <path fill={dark} d="M48 71H73V79L48 85Z"/>
    <g transform={`rotate(${[-6,4,6,-4,4,-2,6,3][i]} 60 51)`}>
      <path fill={skin} stroke={dark} strokeWidth="1.8" d="M32 48C17 38 19 66 34 64Q40 82 61 82Q81 82 86 64C102 64 101 39 88 48V38Q86 15 60 15Q32 15 32 43Z"/>
      <path fill={hair} d={i===1||i===7?"M31 53Q20 35 28 17L38 21Q64 -5 93 17L88 20Q99 28 87 52L81 32Q53 42 38 32Z":i===3?"M30 53V27H90V51L82 33Q59 29 38 33Z":i===5?"M31 53Q14 18 45 16Q78 -5 92 26L87 53L79 32Q51 48 37 31Z":"M31 54Q15 7 58 9Q103 3 89 53Q77 48 67 25Q58 40 34 42Z"}/>
      {(i===3||i===5||i===7)&&<path fill={hair} d="M33 51Q38 69 50 65Q60 59 70 65Q81 70 87 51Q86 84 60 84Q33 82 33 51"/>}
      <g fill="none" stroke={dark} strokeWidth="2" strokeLinecap="round">
        <path d="M41 45q5 -3 10 -1M68 44q6 -3 11 1M60 53l-3 8 5 1"/>
        <path d="M46 52v2M74 52v2" strokeWidth="4"/>
        <path d="M52 68q8 7 16 -1" stroke={i===3||i===5||i===7||i===0?"#fff9ed":dark}/>
        {(i===1||i===4||i===6)&&<><circle cx="46" cy="54" r="10"/><circle cx="74" cy="54" r="10"/><path d="M56 54h8M36 52l-7 -3m55 3 6 -3"/></>}
        {long&&<g stroke="#fbe665" strokeWidth="4"><path d="M28 62v7M93 62v7"/></g>}
      </g>
    </g>
    <path d="M40 87Q60 111 80 87" fill="none" stroke={i===2?dark:"#fffdeb"} strokeWidth="3"/>
  </svg>;
}
