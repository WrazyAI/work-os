// A small two-ink print for the EOD stationery.
export function EodHorizon() {
  return <svg className="eh-print" viewBox="0 0 500 218" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <pattern id="eh-sea" width="12" height="6" patternUnits="userSpaceOnUse">
        <path d="M0 2H12" stroke="currentColor" strokeWidth="1.4"/>
      </pattern>
      <pattern id="eh-hill" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(34)">
        <path d="M1 0V6" stroke="currentColor" strokeWidth="2"/>
      </pattern>
      <clipPath id="eh-sun"><circle cx="283" cy="126" r="76"/></clipPath>
    </defs>
    <g fill="none" stroke="currentColor">
      {Array.from({length: 67}, (_, i) => <path key={i} transform={`rotate(${i*2.7} 283 126)`} d={`M201 126H${i%3===0?166:187}`} strokeWidth=".95"/>)}
      <path d="M38 80q12 -4 21 8q1 -13 18 -16 M104 52q10 -2 14 6q4 -11 17 -11 M70 111q10 -2 16 5q4 -8 14 -9" strokeWidth="2.6" strokeLinecap="round"/>
    </g>
    <path fill="var(--sun)" d="M207 127a76 76 0 1 1 152 0"/>
    <path fill="url(#eh-sea)" d="M120 125H500V218H260z"/>
    <g clipPath="url(#eh-sun)" fill="var(--sun)">
      {Array.from({length:11},(_,i)=><rect key={i} x={208+i*5+(i%3)*6} y={126+6*i} width={145-10*i} height={5-i*.29}/>)}
    </g>
    <path fill="var(--sky)" d="M0 218Q65 118 125 125L201 157L300 218H0M500 86Q422 97 390 139L350 157L472 218H500"/>
    <path fill="url(#eh-hill)" d="M0 218Q65 118 125 125L201 157L300 218H0M500 86Q422 97 390 139L350 157L472 218H500"/>
    <path fill="currentColor" d="M0 218Q74 136 140 180L260 218H0M500 120Q472 141 398 159Q344 177 296 218H500"/>
    <g fill="currentColor">{[405,418,428,447,455,469,484,489].map((x,i)=><path key={x} transform={`translate(${x} ${161-i*4}) scale(${.5+i%3*.22})`} d="M-1 0v-15h-12l8-15h-5l7-15h-4l7-23 7 23H4l7 15H6l8 15H2V0z"/>)}</g>
  </svg>;
}

export function EodOrbit({ step }: {step:number}) {
  return <svg className="eh-orbit" viewBox="0 0 310 210" aria-hidden="true">
    <g transform="rotate(-25 152 107)" fill="none" stroke="currentColor" strokeWidth=".9">
      {Array.from({length:12},(_,i)=><ellipse key={i} cx="152" cy="107" rx={83+i*6} ry={63-i*3}/>)}
    </g>
    <circle cx="152" cy="107" r="64" fill="var(--sun)"/>
    {step>0 && <circle cx={step===2?128:103} cy={step===2?91:73} r="59" fill="var(--sky)"/>}
    <g fill="currentColor">
      <circle cx="258" cy="84" r="7"/>
      <circle cx="60" cy="171" r="4"/>
      {[ [49,48], [211,166], [93,20] ].map(([x,y],i)=><path key={x} transform={`translate(${x} ${y}) scale(${1-i*.22})`} d="M0 -22Q1 -2 18 0Q1 2 0 22Q-1 2 -18 0Q-1 -2 0 -22"/>)}
    </g>
  </svg>;
}
