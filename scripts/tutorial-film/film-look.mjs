/** What every film shares: the site's landscape for its time of day, Otto, the
 * caption card and the cursor. Drawn over the real app, never inside it. */
import {readFileSync} from 'node:fs';
import {SCENE_PALETTES,SCENE_PATHS} from '../../src/modules/work-os/marketing/lesson-scene.ts';

/** On the title card the light rises clear of the words. */
const TITLE_LIGHT={setup:{x:930,y:500},morning:{x:985,y:320},midday:{x:1184,y:180},evening:{x:985,y:190},whole:{x:1184,y:180}};
/** Behind a floating window it sits between the captions and the window. */
export const DESK_LIGHT={x:592,y:300};
const OTTO_ACCENT={setup:'#d2fc64',morning:'#d2fc64',midday:'#a9bdff',evening:'#9a98f2',whole:'#d2fc64'};
const asset=(path,type)=>`data:${type};base64,${readFileSync(new URL(path,import.meta.url)).toString('base64')}`;

function light(moment){
 const {light:fill,moon}=SCENE_PALETTES[moment];
 const rays=moon?'':Array.from({length:28},(_,i)=>`<path d="${i%2?'M-6 -102 0 -140 6 -102Z':'M-7 -102 0 -168 7 -102Z'}" transform="rotate(${i*360/28})"/>`).join('');
 return `<g fill="${fill}"><g class="film-rays">${rays}</g><circle r="96"/></g>`;
}
const svg=(name,body)=>`<svg class="film-layer film-${name}" viewBox="0 0 1440 900" width="1440" height="900" aria-hidden="true">${body}</svg>`;

/** Back to front: sky and light, far hills, near hill. */
export function landscape(moment){
 const p=SCENE_PALETTES[moment];
 return `<div class="film-layer film-sky" style="background:${p.sky}"></div>${svg('light',`<g class="film-light">${light(moment)}</g>`)}${svg('far',`<path d="${SCENE_PATHS.far}" fill="${p.far}"/>`)}${svg('near',`<path d="${SCENE_PATHS.near}" fill="${p.near}"/><g fill="none" stroke="${p.line}" stroke-width="2.5" opacity=".5">${SCENE_PATHS.contours.map(d=>`<path d="${d}"/>`).join('')}</g>`)}`;
}

/** Otto, with the smile the website gives him when he is greeted. */
export function ottoArt(){
 return readFileSync(new URL('./studio-otto.svg',import.meta.url),'utf8')
  .replace('<g class="studio-terminal-idle">','<g class="film-smile"><path d="M48 62q9-15 18 0M94 62q9-15 18 0M69 77q11 13 22 0"/></g><g class="studio-terminal-idle">');
}

/** The second line of a title is set in the site's italic. */
export function headline(title){
 const [first,...rest]=title.split('<br>');
 return `${first}${rest.length?`<br><em>${rest.join('<br>')}</em>`:''}`;
}

export function lookStyles(moment){
 const p=SCENE_PALETTES[moment],night=moment==='evening';
 return `
 @font-face{font-family:Film;src:url(${asset('./InterVariable.woff2','font/woff2')});font-weight:100 900}
 @font-face{font-family:FilmSerif;src:url(${asset('../../public/fonts/InstrumentSerif-Italic.woff2','font/woff2')});font-style:italic}
 .film,.film *{box-sizing:border-box}
 #film-root{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none}
 .film{position:fixed;pointer-events:none;z-index:2147483000;font-family:Film,sans-serif;color:#191b16;font-feature-settings:"cv11"}
 .film-layer{position:absolute;left:0;top:0;width:1440px;height:900px;overflow:visible}
 #film-caption{width:430px;padding:16px 20px 18px;background:#fffdf6;border:1px solid #191b1629;border-radius:16px;box-shadow:0 14px 34px #191b1626}
 #film-caption header{display:flex;align-items:end;justify-content:space-between;height:24px}
 #film-caption small{font-size:13px;font-weight:500;color:#191b16a6;font-variant-numeric:tabular-nums}
 #film-caption svg{width:76px;height:26px;overflow:visible}
 #film-caption strong{display:block;font-size:23px;font-weight:620;line-height:1.16;letter-spacing:-.03em;margin:8px 0 6px;text-wrap:balance}
 #film-caption p{font-size:15.5px;line-height:1.42;letter-spacing:-.006em;margin:0;color:#191b16c4;text-wrap:pretty}
 #film-intro{inset:0;overflow:hidden}
 #film-intro .words{position:absolute;left:92px;top:104px;width:860px;color:${night?'#fffdf6':'#191b16'}}
 #film-intro .words>span{display:block;font-size:21px;font-weight:560;letter-spacing:-.02em}
 #film-intro h1{font-size:98px;font-weight:640;line-height:.95;letter-spacing:-.058em;margin:30px 0 26px}
 #film-intro h1 em{font-family:FilmSerif,serif;font-weight:400;font-size:1.1em;letter-spacing:-.03em}
 #film-intro .words p{font-size:23px;line-height:1.42;letter-spacing:-.015em;max-width:560px;margin:0;text-wrap:balance}
 .film-otto{position:absolute;left:1042px;top:352px;width:284px;height:320px}
 .film-otto svg{display:block;width:100%;height:100%;overflow:visible}
 .film-otto .studio-otto{--studio-phosphor:#f7f8ea!important;--studio-accent:${OTTO_ACCENT[moment]}!important}
 .film-otto .studio-head,.film-otto .studio-arm-left,.film-otto .studio-arm-right,.film-otto .studio-chassis{transform-box:view-box}
 .film-otto .studio-head{transform-origin:80px 109px}.film-otto .studio-chassis{transform-origin:80px 148px}
 .film-otto .studio-arm-left{transform-origin:55px 121px}.film-otto .studio-arm-right{transform-origin:105px 121px}
 .film-otto .film-smile,.film-otto[data-smile] .studio-terminal-idle{display:none}.film-otto[data-smile] .film-smile{display:block}
 .film-otto .studio-eye{transform-box:fill-box;transform-origin:center}
 #film-cursor{width:27px;height:31px;filter:drop-shadow(0 3px 4px #191b1659)}
 #film-ring{width:50px;height:50px;border:2.5px solid #191b16;border-radius:50%;background:#d2fc6499}
 #film-brand{left:50%;bottom:10px;transform:translateX(-50%);font-size:12px;font-weight:500;letter-spacing:-.005em;color:#191b16d9;background:#fffdf6eb;border:1px solid #191b161f;padding:5px 12px;border-radius:99px;white-space:nowrap}
 #film-end{inset:0;overflow:hidden}
 #film-end .words{position:absolute;left:92px;bottom:58px;width:850px;color:#fffdf6}
 #film-end strong{display:block;font-family:FilmSerif,serif;font-style:italic;font-weight:400;font-size:62px;line-height:1;letter-spacing:-.025em}
 #film-end p{font-size:20px;line-height:1.42;letter-spacing:-.012em;margin:16px 0 0;color:#fffdf6d9;max-width:640px}
 #film-end .film-otto{left:1070px;top:398px;width:252px;height:284px}
 `;
}

/** Runs in the page. Builds the overlay once and exposes `window.film`. */
export function mountLook({art,scene,story,light}){
 // A popover shares the browser's top layer with the app's own dialogs, so the
 // captions stay readable while one is open.
 const root=document.createElement('div');root.id='film-root';root.popover='manual';document.body.append(root);root.showPopover();
 const dialogs=()=>[...document.querySelectorAll('dialog:modal,[popover]:popover-open')].filter(e=>e!==root);let above=dialogs();
 const add=(id,html)=>{const e=document.createElement('div');e.id=id;e.className='film';e.innerHTML=html;root.append(e);return e;};
 const caption=add('film-caption','<header><small></small><svg viewBox="0 0 76 26"><path d="M4 22Q38 -16 72 22" fill="none" stroke="#191b16" stroke-opacity=".28" stroke-width="1.8" stroke-linecap="round"/><path class="walked" d="M4 22Q38 -16 72 22" pathLength="1" fill="none" stroke="#191b16" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="0 2"/><circle r="6" fill="#ff643a" stroke="#fffdf6" stroke-width="2"/></svg></header><strong></strong><p></p>');
 add('film-ring','');
 add('film-cursor','<svg viewBox="0 0 26 30"><path d="M3 2v23l6-5 5 9 4-2-5-9h9Z" fill="#fff" stroke="#191b16" stroke-width="1.7" stroke-linejoin="round"/></svg>');
 add('film-brand','Actual desktop app with demonstration data');
 const end=add('film-end',`${scene}<div class="film-otto">${art}</div><div class="words"><strong>${story.end}</strong><p>${story.next}</p></div>`);
 const intro=add('film-intro',`${scene}<div class="film-otto">${art}</div><div class="words"><span>${story.label}</span><h1>${story.headline}</h1><p>${story.promise}</p></div>`);
 end.querySelector('.film-sky').remove();end.querySelector('.film-light').closest('svg').remove();
 const by=id=>document.getElementById(id),q=(root,s)=>root.querySelector(s);
 const smooth=(a,b,v)=>{const p=Math.max(0,Math.min(1,(v-a)/(b-a)));return p*p*(3-2*p);};
 // Otto's own joints: a wave, small weight shifts and the occasional blink.
 const pose=(root,t,wave)=>{
  const swing=wave*(-92+Math.sin(t*9.5)*15);
  q(root,'.studio-arm-right').style.transform=`rotate(${swing}deg)`;
  q(root,'.studio-arm-left').style.transform=`rotate(${Math.sin(t*1.3)*3+wave*10}deg)`;
  q(root,'.studio-head').style.transform=`rotate(${Math.sin(t*1.15)*1.6-wave*3.2}deg)`;
  q(root,'.studio-chassis').style.transform=`scale(${1+Math.sin(t*2)*.002},${1+Math.sin(t*2)*.006})`;
  q(root,'.film-otto').toggleAttribute('data-smile',wave>.5);
  const beat=(t+.7)%3.1,shut=beat<.16?1-Math.abs(beat-.08)/.08:0;
  for(const eye of root.querySelectorAll('.studio-eye'))eye.style.transform=`scaleY(${1-shut*.92})`;
 };
 window.film={
  caption(label,title,copy){q(caption,'small').textContent=label;q(caption,'strong').textContent=title;q(caption,'p').textContent=copy;},
  frame(s){
   const open=dialogs();if(open.some(d=>!above.includes(d))){root.hidePopover();root.showPopover();}above=open;
   const bottom=s.box.position.startsWith('bottom');
   caption.style.cssText=`left:${s.box.x}px;${bottom?`bottom:${900-s.box.y-s.box.height}px`:`top:${s.box.y}px`};opacity:${s.captionOpacity};transform:translateY(${s.shift}px)`;
   const u=s.progress,x=4*(1-u)**2+76*u*(1-u)+72*u*u,y=22*(1-u)**2-32*u*(1-u)+22*u*u;
   q(caption,'circle').setAttribute('cx',x);q(caption,'circle').setAttribute('cy',y);q(caption,'.walked').setAttribute('stroke-dasharray',`${u} 2`);
   // Opening: the words settle, the light climbs, then the land drops away.
   intro.style.visibility=s.leave<1?'visible':'hidden';
   if(s.leave<1){
    const o=s.leave;
    q(intro,'.words').style.cssText=`opacity:${s.enter*(1-smooth(0,.35,o))};transform:translateY(${(1-s.enter)*30-o*90}px)`;
    q(intro,'.film-light').setAttribute('transform',`translate(${light.x} ${light.y+(1-s.enter)*120-o*60})`);
    q(intro,'.film-rays').setAttribute('transform',`rotate(${s.t*5})`);
    q(intro,'.film-sky').style.opacity=1-smooth(.2,.85,o);q(intro,'.film-light').closest('svg').style.opacity=1-smooth(.15,.7,o);
    q(intro,'.film-layer.film-far').style.transform=`translateY(${(1-s.enter)*26+smooth(0,.95,o)*560}px)`;
    q(intro,'.film-layer.film-near').style.transform=`translateY(${smooth(.05,1,o)*420}px)`;
    q(intro,'.film-otto').style.transform=`translateY(${smooth(.05,1,o)*(420+160)}px)`;
    pose(intro,s.t,smooth(.45,.8,s.t)*(1-smooth(2.1,2.5,s.t)));
   }
   end.style.visibility=s.end>0?'visible':'hidden';
   if(s.end>0){
    const up=smooth(0,1,s.end);
    if(story.floating){
     // The desk is this same landscape already, so its hills stay put: the
     // window leaves and one Otto walks in along the ridge.
     for(const layer of end.querySelectorAll('.film-layer'))layer.style.display='none';
     document.querySelector('iframe').style.opacity=1-smooth(0,.4,s.end);
     const left=1-smooth(.2,1,s.end);
     q(end,'.film-otto').style.transform=`translate(${left*400}px,${left*-26-Math.abs(Math.sin(left*Math.PI*4))*12}px)`;
    }else{
     q(end,'.film-layer.film-far').style.transform=`translateY(${(1-up)*520}px)`;
     q(end,'.film-layer.film-near').style.transform=`translateY(${(1-up)*330}px)`;
     q(end,'.film-otto').style.transform=`translateY(${(1-smooth(.15,1,s.end))*520}px)`;
    }
    q(end,'.words').style.cssText=`opacity:${smooth(.55,1,s.end)};transform:translateY(${(1-smooth(.45,1,s.end))*24}px)`;
    pose(end,s.t,s.endWave??0);
   }
   by('film-cursor').style.cssText=`left:${s.pointer.x}px;top:${s.pointer.y}px;opacity:${s.leave<.6||s.end>.3?0:1}`;
   by('film-ring').style.cssText=`left:${s.pointer.x-23}px;top:${s.pointer.y-23}px;opacity:${s.ring};transform:scale(${1.35-s.ring*.75})`;
   by('film-brand').style.opacity=s.leave>=1&&s.end===0?1:0;
  },
 };
}

/** Runs in the page for films captured in real time: eases the same state the
 * frame-by-frame recorder computes itself. */
export function mountPlayer({box,progress}){
 const state={t:0,box,pointer:{x:1180,y:620},enter:0,leave:0,captionOpacity:0,shift:10,progress,end:0,endWave:0,ring:0};
 const moves=[],began=performance.now(),ease=p=>1-(1-p)**3;let clicked=-1e4;
 const tick=()=>{
  const now=performance.now();state.t=(now-began)/1000;
  for(const m of [...moves]){const p=Math.min(1,(now-m.at)/m.ms);for(const k in m.to){const a=m.from[k],b=m.to[k],e=m.linear?p:ease(p);state[k]=typeof b==='object'?{...b,...Object.fromEntries(Object.keys(b).filter(i=>typeof b[i]==='number').map(i=>[i,a[i]+(b[i]-a[i])*e]))}:a+(b-a)*e;}if(p===1){moves.splice(moves.indexOf(m),1);m.done();}}
  state.ring=Math.max(0,1-(now-clicked)/500);window.film.frame(state);requestAnimationFrame(tick);
 };
 requestAnimationFrame(tick);
 window.filmPlayer={
  set(values){Object.assign(state,values);},click(){clicked=performance.now();},
  to(values,ms,linear=false){return new Promise(done=>moves.push({at:performance.now(),ms,linear,to:values,from:Object.fromEntries(Object.keys(values).map(k=>[k,state[k]])),done}));},
 };
}

export function lookData(story){
 return {art:ottoArt(),scene:landscape(story.moment),light:TITLE_LIGHT[story.moment],story:{label:story.label,headline:headline(story.title),promise:story.promise,end:story.end,next:story.next,floating:!!story.floating}};
}
