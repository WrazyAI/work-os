#!/usr/bin/env node
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {chooseCaptionBox,validateTake} from './quality.mjs';
import {stories} from './stories.mjs';
import {DESK_LIGHT,landscape,lookData,lookStyles,mountLook} from './film-look.mjs';
import {FILM_API_PORT,startFilmServer} from './film-server.mjs';
import {createOttoFilmApi,FILM_NOW} from './otto-fixtures.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/home/dev/agent-os/node_modules/playwright');
const slug=process.argv[2],story=stories[slug];assert(story,`Unknown story ${slug}`);
const dry=process.argv.includes('--preflight'),fps=60;
const out=resolve(process.env.FILM_OUT||'/tmp/work-os-render/recuts/output',slug);mkdirSync(out,{recursive:true});
let server,encoder,browser;
const sourceCommit=execFileSync('git',['rev-parse','--short=8','HEAD'],{cwd:import.meta.dirname,encoding:'utf8'}).trim();
const evidence={slug,sourceCommit,source:'Actual current companion · Demonstration data',actions:[],chapters:[],errors:[],backendCalls:[],fps};
try{
 // Most films run the companion's own offline demonstration day. A story with
 // a `service` needs saved data, so it runs beside the made-up data service.
 const appRoot=story.service?process.env.FILM_SERVICE_APP||'desktop/work-os-companion/dist-otto-film':process.env.FILM_APP||'desktop/work-os-companion/dist-film';
 const filmNow=story.now??(story.service?FILM_NOW:'2026-11-04T16:45:00Z');
 const service=story.service?createOttoFilmApi({phase:story.service,now:filmNow,seed:JSON.parse(readFileSync(process.env.FILM_SEED,'utf8'))}):null;
 server=await startFilmServer({appRoot,api:()=>service,port:service?FILM_API_PORT:0,onError:message=>evidence.errors.push(message)});
 const {base}=server;
 browser=await chromium.launch({headless:true,executablePath:process.env.FILM_CHROMIUM||undefined,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const page=await context.newPage();page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(30000);
 page.on('pageerror',e=>evidence.errors.push(e.message));
 await page.route('**/*',route=>{
  const url=route.request().url();if((!service&&url.includes('/api/'))||(!url.startsWith(base)&&/^https?:/.test(url))){evidence.backendCalls.push(url);return route.abort();}return route.continue();
 });
 // The app's clock follows the film, not the slower capture.
 await context.addInitScript(start=>{
  const Actual=Date,base=Actual.parse(start),now=()=>{let ms=0;try{ms=window.top.__filmMs||0;}catch{}return base+ms;};
  window.Date=class extends Actual{constructor(...args){super(...(args.length?args:[now()]));}static now(){return now();}};
 },filmNow);
 // Setup is drawn frame by frame from the page's own clock, so for that film the
 // clock, frames and timers all follow the film too, once it has started.
 if(story.filmClock)await context.addInitScript(()=>{
  const perf=performance.now.bind(performance),frame=requestAnimationFrame.bind(window),set=setTimeout.bind(window),clear=clearTimeout.bind(window),due=new Map();let began=null,id=1e6;
  const now=()=>{const film=window.__filmMs;if(film===undefined)return perf();began??=perf();return began+film;};
  performance.now=now;window.requestAnimationFrame=then=>frame(()=>then(now()));
  window.setTimeout=(then,ms=0,...args)=>{if(typeof then!=='function')return set(then,ms,...args);const key=++id;due.set(key,{at:now()+(Number(ms)||0),run:()=>then(...args)});return key;};
  window.clearTimeout=key=>{if(!due.delete(key))clear(key);};
  const pass=()=>{const t=now();for(const [key,each] of [...due].sort((a,b)=>a[1].at-b[1].at))if(each.at<=t&&due.delete(key))each.run();};
  setInterval(pass,4);
 });
 let app=page;
 if(story.floating){
  // Give the capture stage the same secure localhost origin as its real app
  // window (an opaque about:blank parent disables crypto in child frames).
  await page.goto(base+'/?offline',{waitUntil:'domcontentloaded'});
  await page.setContent(`<body style="margin:0;overflow:hidden"><div id="film-desk" style="position:fixed;inset:0">${landscape(story.moment)}</div><iframe title="Actual companion window" src="${base+story.url}" style="position:absolute;left:760px;top:70px;width:540px;height:760px;border:0;background:transparent"></iframe></body>`);
  app=await (await page.locator('iframe').elementHandle()).contentFrame();
 }else await page.goto(base+story.url,{waitUntil:'domcontentloaded'});
 await app.locator(story.ready||'.masthead').waitFor({timeout:20000});
 await app.locator('.boot-overlay').waitFor({state:'detached'});
 if(!story.preview)await app.getByRole('button',{name:'Expand sidebar',exact:true}).click();
 // Clear arrival notices with their own buttons before the take.
 for(const dismiss of await app.locator('.notification-dismiss').all())await dismiss.click();
 const look=lookData(story);
 await page.addStyleTag({content:`*{cursor:none!important}html{scroll-behavior:auto!important}.debug-notice,.notice.debug{display:none!important}${story.hide?`${story.hide}{display:none!important}`:''}${lookStyles(story.moment)}`});
 if(story.floating)await page.evaluate(({x,y})=>document.querySelector('#film-desk .film-light').setAttribute('transform',`translate(${x} ${y})`),DESK_LIGHT);
 // The app asks for Inter first. Windows and macOS builds find it or a system
 // face; this worker may have neither, so hand it the same file the site uses.
 await app.addStyleTag({content:`@font-face{font-family:Inter;src:url(${base}/assets/film-Inter.woff2);font-weight:100 900}`});await app.evaluate(()=>document.fonts.load('500 16px Inter'));
 await page.evaluate(mountLook,look);
 let frames=0,pointer={x:1250,y:750},box=chooseCaptionBox([]),enter=0,leave=0,captionOpacity=0,shift=0,progress=0,end=0,endWave=0,lastClick=-100;
 const ease=p=>1-(1-p)**3,lerp=(a,b,p)=>a+(b-a)*p;
 if(!dry){encoder=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','2','-preset','fast','-crf','20','-pix_fmt','yuv420p','-g','120','-movflags','+faststart',out+'/silent.mp4'],{stdio:['pipe','ignore','inherit']});encoder.on('error',e=>evidence.errors.push(e.message));}
 const cdp=await context.newCDPSession(page);await cdp.send('Animation.enable');
 let paced=performance.now(),pacedFrames=0;
 async function render(seconds,update=()=>{}){
  if(dry)await page.waitForTimeout(Math.min(seconds*1000,300));
  const count=dry?1:Math.round(seconds*fps);
  for(let n=0;n<count;n++){
   const p=count===1?1:n/(count-1);await update(p);const t=frames/fps;
   await page.evaluate(s=>{window.__filmMs=s.t*1000;window.film.frame(s);},{t,box,pointer,enter,leave,captionOpacity,shift,progress,end,endWave,ring:Math.max(0,1-(t-lastClick)/.5)});
   if(!dry){const image=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:90,fromSurface:true,optimizeForSpeed:true});if(!encoder.stdin.write(Buffer.from(image.data,'base64')))await once(encoder.stdin,'drain');}
   frames+=dry?Math.round(seconds*fps):1;
   // Capturing is slower than real time. Slow the app's own animations by the
   // same amount, so they run at their true speed in the finished film.
   if(!dry&&++pacedFrames===30){
    const now=performance.now(),rate=Math.min(1,pacedFrames/fps/((now-paced)/1000));paced=now;pacedFrames=0;
    await cdp.send('Animation.setPlaybackRate',{playbackRate:Math.max(.05,rate)});evidence.playbackRate=rate;
   }
  }
 }
 const locator=action=>action.selector?app.locator(action.selector).first():app.getByRole(action.role||'button',{name:action.name,exact:action.exact!==false}).first();
 async function scrollTo(target){
  const from=await page.evaluate(()=>scrollY),to=typeof target==='number'?target:await target.evaluate(e=>scrollY+e.getBoundingClientRect().top-210);
  await render(1,p=>page.evaluate(y=>window.scrollTo(0,y),lerp(from,Math.max(0,to),p*p*(3-2*p))));
  const actual=await page.evaluate(()=>scrollY);evidence.actions.push({at:frames/fps,type:'scroll',distance:actual-from});
 }
 async function scrollWithin({selector,to:target}){
  const el=app.locator(selector),from=await el.evaluate(e=>e.scrollTop),to=await el.evaluate((e,to)=>to==='bottom'?e.scrollHeight-e.clientHeight:to,target);
  await render(1.2,p=>el.evaluate((e,y)=>{e.scrollTop=y;},lerp(from,to,p*p*(3-2*p))));evidence.actions.push({type:'scroll',distance:to-from,at:frames/fps});
 }
 await render(2.6,p=>{enter=ease(Math.min(1,p*2.4));});
 await page.screenshot({path:out+'/poster.png'});
 await render(1.15,p=>{leave=p;});leave=1;
 for(let i=0;i<story.scenes.length;i++){
  const scene=story.scenes[i];
  await render(.22,p=>{captionOpacity=1-p;shift=-8*p;});
  if(scene.scroll!==undefined)await scrollTo(typeof scene.scroll==='string'?page.locator(scene.scroll).first():scene.scroll);
  if(scene.scrollWithin)await scrollWithin(scene.scrollWithin);
  const subjects=[];if(scene.subject){const s=await app.locator(scene.subject).first().boundingBox();assert(s,`Missing subject ${scene.subject}`);subjects.push(s);}if(story.floating)subjects.push({x:760,y:70,width:540,height:760});
  box=chooseCaptionBox(subjects,scene.position||(['bottom-right','top-left','bottom-left','top-right'][i%4]));
  await page.evaluate(a=>window.film.caption(...a),[`${i+1} of ${story.scenes.length}`,scene.title,scene.copy]);
  evidence.chapters.push({at:frames/fps,title:scene.title,copy:scene.copy,position:box.position,box});
  const walked=progress,ahead=(i+1)/story.scenes.length;
  await render(.5,p=>{captionOpacity=ease(Math.min(1,p*1.4));shift=10*(1-ease(p));progress=lerp(walked,ahead,ease(p));});
  for(const action of scene.actions||[]){
   if(action.type==='assertViewport'){
    const rect=await app.locator(action.selector).boundingBox();assert(rect,`Missing visible subject ${action.selector}`);
    const bounds=story.floating?{x:760,y:70,width:540,height:690}:{x:0,y:0,width:1440,height:900};
    assert(rect.x>=bounds.x&&rect.y>=bounds.y&&rect.x+rect.width<=bounds.x+bounds.width&&rect.y+rect.height<=bounds.y+bounds.height,`${action.selector} is fully inside the reading window`);
    evidence.actions.push({at:frames/fps,type:'viewport',selector:action.selector,fullyVisible:true,rect});continue;
   }
   if(action.type==='assertSelector'){await app.locator(action.selector).waitFor();continue;}
   if(action.type==='assert'){await app.locator('#root').getByText(action.text,{exact:false}).first().waitFor();continue;}
   if(action.type==='scrollWithin'){await scrollWithin(action);continue;}
   if(action.type==='until'||action.type==='gone'){const there=action.type==='until';let waited=0;while((await app.locator(action.selector).count()>0)!==there){assert(waited<20,`${action.selector} never ${there?'came':'left'}`);await render(.2);waited+=.2;}continue;}
   if(action.type==='look'){await render(action.seconds);continue;}
   if(action.type==='key'){await render(.3);await page.keyboard.press(action.key);evidence.actions.push({type:'key',key:action.key,at:frames/fps});await render(.5);continue;}
   if(action.type==='typeFocused'){for(const char of action.value){await page.keyboard.type(char);await render(.045);}evidence.actions.push({type:'fill',at:frames/fps,value:action.value});continue;}
   const target=locator(action);await target.waitFor({state:'visible'});
   if(story.floating)await target.scrollIntoViewIfNeeded();
   let rect=await target.boundingBox();assert(rect,'Action has bounds');
   if(rect.y<20||rect.y+rect.height>870){await scrollTo(target);rect=await target.boundingBox();}
   const safe=chooseCaptionBox([rect],box.position);if(safe.position!==box.position){box=safe;evidence.chapters.push({at:frames/fps,title:scene.title,copy:scene.copy,position:box.position,box});}
   const from={...pointer},to={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
   await render(.65,p=>{pointer={x:lerp(from.x,to.x,ease(p)),y:lerp(from.y,to.y,ease(p))};});
   const label=action.name||action.label||(await target.textContent()).trim();await target.click();lastClick=frames/fps;
   evidence.actions.push({at:frames/fps,type:'click',label});await render(.45);
   if(action.type==='fill'){
    await target.fill('');for(const char of action.value){await target.pressSequentially(char);await render(.045);}
    evidence.actions.push({type:'fill',at:frames/fps,value:action.value});
   }
   await render(action.hold??.6);
  }
  await render(scene.hold??3.1);
  await page.screenshot({path:out+`/scene-${i+1}.png`});
  writeFileSync(out+`/scene-${i+1}.txt`,await app.locator('#root').innerText());
 }
 await render(1.1,p=>{captionOpacity=Math.max(0,1-p*3);end=p;});
 await render(3,p=>{const t=p*3;endWave=Math.max(0,Math.min(1,t/.35))*Math.max(0,Math.min(1,(2.2-t)/.4));});
 await page.screenshot({path:out+'/end.png'});
 writeFileSync(out+'/take.json',JSON.stringify(evidence,null,2));validateTake(evidence);evidence.frames=frames;evidence.duration=frames/fps;evidence.preflight=dry;
 if(encoder){encoder.stdin.end();const [code]=await once(encoder,'exit');assert.equal(code,0,'Encoder succeeds');encoder=null;}
 const stamp=t=>{const ms=Math.round(t*1000);return `00:${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
 writeFileSync(out+'/'+slug+'.vtt','WEBVTT\n\n'+evidence.chapters.map((c,i)=>`${stamp(c.at)} --> ${stamp(evidence.chapters[i+1]?.at??evidence.duration)} line:${c.position.startsWith('top')?'15%':'75%'} position:${c.position.endsWith('left')?'3%':'67%'} align:start size:30%\n${c.title}\n${c.copy}`).join('\n\n')+'\n');
 writeFileSync(out+'/evidence.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify({slug,dry,duration:evidence.duration,actions:evidence.actions.length,out}));
}finally{if(encoder)encoder.kill('SIGTERM');if(browser)await browser.close();if(server)await server.close();}
