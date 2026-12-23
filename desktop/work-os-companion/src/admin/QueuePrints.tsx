import { useId } from "react";

export function LedgerPrint({recaps=false}:{recaps?:boolean}) {
  const hatch=useId();
  return <svg viewBox="0 0 270 162" aria-hidden className="qt-print">
    <defs><pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(37)"><path d="M0 0V4" stroke="#181915" strokeWidth="1.8"/></pattern></defs>
    <ellipse cx="141" cy="143" rx="115" ry="12" fill={`url(#${hatch})`}/>
    <g stroke="#191b15" strokeWidth="2.7" strokeLinejoin="round" strokeLinecap="round" fill="#fffef7">
      <g transform="translate(70 12) rotate(-13 58 66)">
        <rect x="-5" y="11" width="116" height="122" rx="8" fill="#191b15"/>
        <rect y="6" width="116" height="122" rx="8" fill="#354ced"/>
        <rect x="9" y="15" width="98" height="105" rx="3"/>
        <path d="M28 24V9Q28 5 33 5H45Q58 -12 71 5H83Q88 5 88 9V24Z" fill="#ff7747"/>
        {[38,65,92].map((y,i)=><g transform={"translate(20 "+y+")"} key={y}>
          {recaps?<circle cx="8" cy="8" r="8" fill={i===1?"#ff7747":"#d2fc64"}/>:<rect width="16" height="16" rx="3" fill={i===2?"#fffef7":"#d2fc64"}/>}
          {!recaps&&i!==2&&<path d="M3 7l5 6L21 -3" strokeWidth="3.5" fill="none"/>}
          <path d="M28 4h44M28 12h29"/>
        </g>)}
      </g>
      <g transform="translate(207 17) rotate(32)">
        <path d="M0 5Q0 0 5 0H15Q20 0 20 5V111L10 134 0 111Z" fill="#ff7446"/>
        <path d="M0 111H20L10 134Z"/><path d="M7 126H13L10 134Z" fill="#191b15"/>
        <path d="M0 16H20V24H0Z"/><path d="M6 25v85M14 25v85"/>
      </g>
      <g transform="translate(64 103) rotate(-9)">
        <path d={Array.from({length:32},(_,i)=>{const r=i%2?29:35;return (i?"L":"M")+r*Math.cos(i*Math.PI/16)+" "+r*Math.sin(i*Math.PI/16)}).join("")+"Z"} fill="#334be7"/>
        <path d={recaps?"M-14 1h7l5 -14 5 26 5 -12h7":"M-13 -1l9 10 18 -19"} fill="none" stroke="#fffef7" strokeWidth="5"/>
      </g>
      <path d="M35 17v34M18 34h34M23 22l24 24M23 46l24-24M236 75v24M224 87h24M228 79l16 16M228 95l16-16"/>
    </g>
  </svg>;
}

export function Stamp({i}:{i:number}) {
  return <svg className="qt-stamp" viewBox="0 0 116 92" aria-hidden>
    <g stroke="#191b15" strokeLinejoin="round" strokeWidth="2.4" fill="#fffef7">
      {i===0 ? <g transform="rotate(-23 58 46)">
        <circle cx="58" cy="46" r="33" fill="#394ded"/>
        <path d="M25 40C-5 42 -6 65 58 65S120 44 91 40L91 48Q104 54 58 54T25 48Z"/>
        <path d="M35 25q-3 12 36 11m-47 5q14 8 52 4M36 71q20 6 39 3" fill="none"/>
        <path d="M90 10v22M79 21h22M10 55v19M1 65h18"/>
      </g> : i===1 ? <g transform="rotate(12 58 46)">
        <path d="M58 4L96 23V66L58 87 20 66V23Z"/>
        <path d="M20 23L58 43V87L20 66Z" fill="#ff7343"/>
        <path d="M58 43L96 23V66L58 87Z" fill="#d5fb70"/>
        <path d="M38 14L77 33V47L85 43V29L46 10Z" fill="#191b15"/>
        <path d="M27 55l16 8m-16-2 11 5"/>
      </g> : <g>
        {Array.from({length:10},(_,j)=><ellipse key={j} cx="58" cy="23" rx="10" ry="20" transform={`rotate(${j*36} 58 46)`}/>)}
        <circle cx="58" cy="46" r="21" fill="#ffc54a"/>
        <path d="M50 48q8 13 17 0M52 37v6m11-6v6" fill="none" strokeLinecap="round" strokeWidth="3"/>
      </g>}
    </g>
  </svg>;
}

export function DatePrint({day}:{day:string}) {
  return <svg viewBox="0 0 132 120" aria-hidden className="qt-calendar">
    <g stroke="#181a15" strokeWidth="2.5" fill="#fffef7" transform="rotate(-8 66 60)" strokeLinejoin="round">
      <path d="M28 23H111L125 108H45Z" fill="#191b15"/>
      <path d="M19 18H110L100 108H8Z"/>
      <path d="M20 14H111L100 102H9Z"/>
      <path d="M20 14H111L108 39H17Z" fill="#ff7242"/>
      {[32,52,72,92].map(x=><rect key={x} x={x} y="6" rx="4" width="7" height="20"/>)}
      <text x="58" y="88" textAnchor="middle" fill="#191b15" stroke="none" fontSize="54" letterSpacing="-4" fontWeight="780">{day.slice(-2)}</text>
    </g>
  </svg>;
}
