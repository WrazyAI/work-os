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
