#!/usr/bin/env node
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createOttoFilmApi,FILM_NOW} from './otto-fixtures.mjs';
import {ottoParts} from './otto-story.mjs';
import {fingerprintBuild} from './otto-provenance.mjs';
import {DESK_LIGHT,landscape,lookData,lookStyles,mountLook,mountPlayer} from './film-look.mjs';
import {FILM_API_PORT,startFilmServer} from './film-server.mjs';
import {chooseCaptionBox} from './quality.mjs';

const require=createRequire(import.meta.url);
const playwrightPath=process.env.PLAYWRIGHT_PATH;
if(!playwrightPath)throw Error('Set PLAYWRIGHT_PATH to the render worker\'s Playwright module');
const {chromium}=require(playwrightPath);
const dry=process.argv.includes('--preflight'),serve=process.argv.includes('--serve');
const only=process.argv.includes('--part')?process.argv[process.argv.indexOf('--part')+1]:null;
const appRoot=resolve(process.env.FILM_APP||'desktop/work-os-companion/dist-otto-film');
const out=resolve(process.env.FILM_OUT||'/tmp/opencode/otto-film',dry?'preflight':'capture');mkdirSync(out,{recursive:true});
const seed=JSON.parse(readFileSync(process.env.FILM_SEED||'/tmp/opencode/otto-seed.json','utf8'));
const buildFingerprint=fingerprintBuild(appRoot);
// The filming build always calls FILM_API_PORT. FILM_PORT moves the real server,
// and the browser is told where it went, so two parts can record side by side.
const PORT=Number(process.env.FILM_PORT||FILM_API_PORT);
let api=createOttoFilmApi({phase:'workday',seed});
/** How much slower than life the take runs while the camera is on. The page's
 * clocks, timers, animations and voice all slow down together, so a busy
 * computer still paints every frame of the finished film. */
const SLOW=dry?1:Number(process.env.FILM_SLOW||4);let slow=1;
let evidence,sceneEvidence,recordingStart=0,activeSpeech=null;
const server=await startFilmServer({appRoot,api:()=>api,port:PORT,slow:()=>slow,onRequest:request=>evidence?.fixtureRequests.push(request),onError:message=>evidence?.errors.push(message)});
if(serve){console.log(`Otto offline film fixture: ${server.base}/?token=demonstration-only`);await new Promise(()=>{});}
/** Record what the browser paints, then lay the frames on an exact 60 fps
 * timeline at normal speed. No display server is needed, and encoding waits
 * until the scene is over so it cannot cost frames. */
async function startCapture(page,file){
 const cdp=await page.context().newCDPSession(page),frames=[];
 cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{frames.push({at:metadata.timestamp,data});cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});});
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1440,maxHeight:900,everyNthFrame:1});
 while(!frames.length)await page.waitForTimeout(10);
 const started=frames[0].at*1000;
 return {started,async finish(){
  const total=Math.round((Date.now()-started)/1000/slow*60);await cdp.send('Page.stopScreencast');
  const encoder=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','3','-preset','fast','-crf','21','-pix_fmt','yuv420p','-g','120','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit']});
  const exit=once(encoder,'exit');let at=0;
  for(let n=0;n<total;n++){while(at+1<frames.length&&frames[at+1].at*1000<=started+n*1000/60*slow)at++;if(!encoder.stdin.write(Buffer.from(frames[at].data,'base64')))await once(encoder.stdin,'drain');}
  encoder.stdin.end();const [code]=await exit;assert.equal(code,0,'Encoder succeeds');return frames.length;
 }};
}
let browser,capture;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.FILM_CHROMIUM||undefined,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required',...(PORT===FILM_API_PORT?[]:[`--host-resolver-rules=MAP 127.0.0.1:${FILM_API_PORT} 127.0.0.1:${PORT}`])]});
 for(const part of ottoParts.filter(p=>!only||p.id===only)){
  const dir=resolve(out,part.id);mkdirSync(dir,{recursive:true});
  evidence={id:part.id,title:part.title,preflight:dry,buildFingerprint,fixtureRequests:[],backendCalls:[],errors:[],scenes:[]};
  try{
   for(const scene of part.scenes){
    recordingStart=0;activeSpeech=null;
    api=createOttoFilmApi({phase:part.phase,seed,now:part.now});
    sceneEvidence={surface:scene.surface,actions:[],speech:[],alternate:!!scene.alternate};evidence.scenes.push(sceneEvidence);
    slow=1;const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
    await context.route('**/*',route=>{const url=route.request().url();if(/^https?:/.test(url)&&!url.startsWith('http://127.0.0.1:1455/')){evidence.backendCalls.push(url);return route.abort();}return route.continue();});
    const page=await context.newPage();page.setDefaultTimeout(9000*SLOW);page.on('pageerror',e=>evidence.errors.push(e.message));
    await context.addInitScript(({now,seedNextSteps})=>{
     // One clock for the whole page. filmRate(4) makes everything after it run
     // four times slower than life; the recorder speeds the film back up.
     const real=performance.now.bind(performance);let rate=1,realAt=real(),filmAt=realAt;
     const clock=()=>filmAt+(real()-realAt)/rate;
     window.filmRate=next=>{filmAt=clock();realAt=real();rate=next;};
     performance.now=clock;
     const later=window.setTimeout.bind(window),every=window.setInterval.bind(window),paint=window.requestAnimationFrame.bind(window);
     window.setTimeout=(run,ms,...args)=>later(run,(ms||0)*rate,...args);window.setInterval=(run,ms,...args)=>every(run,(ms||0)*rate,...args);
     window.requestAnimationFrame=run=>paint(()=>run(clock()));
     const ActualDate=Date,base=clock();class FilmDate extends ActualDate{constructor(...args){super(...(args.length?args:[Date.parse(now)+clock()-base]))}static now(){return Date.parse(now)+clock()-base}}window.Date=FilmDate;
     const audioBegan=new WeakMap();
     Object.defineProperty(BaseAudioContext.prototype,'currentTime',{configurable:true,get(){if(!audioBegan.has(this))audioBegan.set(this,clock());return (clock()-audioBegan.get(this))/1000;}});
     // Voice events use the wall clock, the one the video frames are stamped with.
     // The page's own time origin can sit seconds away from it.
     // The native vault is supplied by a filming-build-only adapter. It seeds
     // a genuine stored conversation card, not a product DOM or approval state.
     if(seedNextSteps)localStorage.setItem('otto-film:seed-chat',JSON.stringify([{id:'next-steps-film-recap',role:'assistant',text:'Recap confirmed — here is what could come next:',createdAt:now,nextSteps:seedNextSteps}]));
     const originalPlay=HTMLMediaElement.prototype.play;
     HTMLMediaElement.prototype.play=function(){if(!this.dataset.filmObserved){this.dataset.filmObserved='1';for(const name of ['playing','pause','ended'])this.addEventListener(name,()=>{if(this.duration>1){window.__filmAudioPlaying=name==='playing';void window.filmMediaEvent({event:name,at:ActualDate.now(),currentTime:this.currentTime,duration:this.duration})}})}return originalPlay.call(this)};
     // The real recap player uses Web Audio, not a media element. Observe its
     // actual start/stop clock without replacing playback or changing UI state.
     const nativeStart=AudioBufferSourceNode.prototype.start,nativeStop=AudioBufferSourceNode.prototype.stop;
     const audioStarts=new WeakMap();
     const finish=node=>{const s=audioStarts.get(node);if(!s)return;audioStarts.delete(node);window.__filmAudioPlaying=false;void window.filmMediaEvent({event:'ended',at:ActualDate.now(),currentTime:Math.min(s.duration,s.offset+node.context.currentTime-s.started),duration:s.duration});};
     AudioBufferSourceNode.prototype.start=function(...args){this.playbackRate.value/=rate;const result=nativeStart.apply(this,args);if(this.buffer?.duration>1){audioStarts.set(this,{duration:this.buffer.duration,started:this.context.currentTime,offset:args[1]??0});window.__filmAudioPlaying=true;void window.filmMediaEvent({event:'playing',at:ActualDate.now(),currentTime:args[1]??0,duration:this.buffer.duration});this.addEventListener('ended',()=>finish(this),{once:true});}return result;};
     AudioBufferSourceNode.prototype.stop=function(...args){finish(this);return nativeStop.apply(this,args);};
    },{now:part.now??FILM_NOW,seedNextSteps:scene.seedNextSteps?{...api.handle('GET','/api/work-os/me/activity-intervals/film-recap/next-steps'),states:{},failures:{},error:null}:null});
    await context.exposeBinding('filmMediaEvent',(_source,event)=>{
     if(!recordingStart)return;
     if(event.event==='playing'){activeSpeech={at:((event.at-recordingStart)/1000/slow),source:'voices/warm.mp3',duration:0,mediaDuration:event.duration};}
     else if(activeSpeech){activeSpeech.duration=event.currentTime;sceneEvidence.speech.push(activeSpeech);activeSpeech=null;}
    });
    await page.goto('http://127.0.0.1:1455/?preview-connect');
    const index=ottoParts.indexOf(part),last=index===ottoParts.length-1&&scene.surface==='app';
    await page.setContent(`<html><head><style>*{box-sizing:border-box}body{margin:0;overflow:hidden}#film-desk{position:fixed;inset:0}iframe{position:absolute;border:0;background:transparent}#mainapp{inset:0;width:1440px;height:900px;transition:transform .5s cubic-bezier(.2,.8,.2,1),opacity .3s}#avatar{left:820px;top:85px;width:540px;height:760px}iframe.away{visibility:hidden;opacity:0}#mainapp.away{transform:translateY(40px) scale(.97)}</style></head><body><div id="film-desk">${landscape(part.moment)}</div><iframe id="mainapp" title="Actual Work OS desktop workspace" src="/?token=demonstration-only&guides=seen"></iframe><iframe id="avatar" title="Actual floating Otto" src="/?window=avatar&token=demonstration-only"></iframe></body></html>`);
    const show=surface=>page.evaluate(surface=>{document.querySelector('#mainapp').classList.toggle('away',surface!=='app');document.querySelector('#avatar').classList.toggle('away',surface!=='floating');},surface);
    const main=await(await page.locator('#mainapp').elementHandle()).contentFrame();
    const avatar=await(await page.locator('#avatar').elementHandle()).contentFrame();
    await main.locator('.masthead').waitFor({timeout:25000});await main.locator('.boot-overlay').waitFor({state:'detached',timeout:25000});
    await avatar.locator('.avatar-orb,.avatar-panel').first().waitFor({state:'attached',timeout:25000});
    // Clear unrelated arrival flyouts through their real controls before the
    // take; never hide a warning with a filming stylesheet.
    await show('app');
    for(const dismiss of await main.locator('.notification-dismiss').all())await dismiss.click();
    await main.getByRole('button',{name:'Expand sidebar',exact:true}).click();await page.mouse.move(700,820);
    await show(scene.surface);
    if(scene.surface==='floating'&&await avatar.locator('.avatar-panel').isVisible())await avatar.getByRole('button',{name:'Collapse companion',exact:true}).click();
    if(part.id==='confirm'&&scene.surface==='floating'){
     await avatar.locator('.avatar-bubble-listen').click();
     await avatar.locator('.avatar-bubble-confirm').waitFor({timeout:30000});
     sceneEvidence.preparation='The previous part already played this recap; its actual player was allowed to finish before this confirmation take.';
    }
    if(scene.seedNextSteps&&scene.surface==='floating'){
     await avatar.locator('.avatar-orb').click();await avatar.locator('.chat-next-steps').waitFor();
     await avatar.getByRole('button',{name:'Collapse companion',exact:true}).click();
    }
    let app=scene.surface==='floating'?avatar:main;
    await page.evaluate(()=>{window.filmHandoffs=[];window.filmChannel=new BroadcastChannel('work-os.mascot-preview.v1');window.filmChannel.onmessage=({data})=>{if(['work-os://avatar-open-plan','work-os://avatar-open-eod','work-os://avatar-open-focus'].includes(data.event)){window.filmHandoffs.push(data.event);document.querySelector('#mainapp').classList.remove('away');document.querySelector('#avatar').classList.add('away');window.film.caption('Opened in the app',window.filmCaption.title,window.filmCaption.copy);}}});
    for(const frame of [main,avatar])await frame.addStyleTag({content:`*{cursor:none!important}.notice.debug,.debug-notice{display:none!important}@font-face{font-family:Inter;src:url(/assets/film-Inter.woff2);font-weight:100 900}`});
    await avatar.evaluate(()=>document.fonts.load('500 16px Inter'));
    const box=chooseCaptionBox([],scene.position??'bottom-left'),titled=scene.surface==='floating';
    const look=lookData({moment:part.moment,label:'A workday with Otto',title:part.headline,promise:part.subtitle,end:'See you tomorrow.',next:'Your report is with your manager and your day is on record.'});
    await page.addStyleTag({content:`*{cursor:none!important}${lookStyles(part.moment)}`});
    await page.evaluate(({x,y})=>document.querySelector('#film-desk .film-light').setAttribute('transform',`translate(${x} ${y})`),DESK_LIGHT);
    await page.evaluate(mountLook,look);
    await page.evaluate(({scene,titled})=>{window.filmCaption={title:scene.caption,copy:scene.copy};window.film.caption(titled?'With floating Otto':'In the app',scene.caption,scene.copy);},{scene,titled});
    await page.evaluate(mountPlayer,{box,progress:(index+(titled?0:.5))/ottoParts.length});
    if(!titled)await page.evaluate(()=>window.filmPlayer.set({leave:1}));
    const play=(values,ms,linear)=>page.evaluate(([values,ms,linear])=>window.filmPlayer.to(values,ms,linear),[values,dry?80:ms,linear]);
    const wait=seconds=>page.waitForTimeout((dry?Math.min(seconds,.3):seconds)*1000*slow);
    if(!dry){
     const motion=await context.newCDPSession(page);await motion.send('Animation.enable');await motion.send('Animation.setPlaybackRate',{playbackRate:1/SLOW});
     for(const frame of page.frames())await frame.evaluate(rate=>window.filmRate(rate),SLOW);
     slow=SLOW;
    }
    if(!dry)capture=await startCapture(page,resolve(dir,scene.surface+'.mp4'));
    recordingStart=capture?.started??Date.now();
    if(titled){await play({enter:1},900);await wait(1.5);await page.screenshot({path:resolve(dir,'title.png')});await play({leave:1},950,true);}
    else await wait(.35);
    await play({captionOpacity:1,shift:0,progress:(index+(titled?.5:1))/ottoParts.length},450);
    const elapsed=()=>(Date.now()-recordingStart)/1000/slow;
    const bounds=target=>target.boundingBox();
    const locate=action=>action.selector?app.locator(action.selector).first():app.getByRole(action.role||'button',{name:action.name,exact:action.exact!==false}).first();
    const press=async(target,label)=>{
     await target.waitFor({state:'visible'});await target.scrollIntoViewIfNeeded();const r=await bounds(target);assert(r,'Click target has bounds');
     const x=r.x+r.width/2,y=r.y+r.height/2;
     await play({pointer:{x,y}},480);await page.evaluate(()=>window.filmPlayer.click());await target.click();sceneEvidence.actions.push({type:'click',label,at:elapsed()});await wait(.45);
    };
    for(const action of scene.actions){
     if(action.type==='wait'){await wait(action.seconds);continue;}
     if(action.type==='handoff'){await page.waitForFunction(event=>window.filmHandoffs.includes(event),action.event);app=main;sceneEvidence.actions.push({type:'handoff',event:action.event});await wait(.7);continue;}
     if(action.type==='assert'){await app.getByText(action.text,{exact:false}).first().waitFor();sceneEvidence.actions.push({type:'assert',text:action.text});continue;}
     if(action.type==='assertSelector'){await app.locator(action.selector).waitFor();continue;}
     if(action.type==='assertCollapsed'){assert.equal(await avatar.locator('.avatar-panel').isVisible(),false);sceneEvidence.actions.push({type:'collapsed',value:true});continue;}
     if(action.type==='fill'){const target=locate(action);await press(target,action.selector);await target.fill('');await target.pressSequentially(action.value,{delay:dry?1:34*slow});sceneEvidence.actions.push({type:'fill',value:action.value});continue;}
     if(action.type==='closePlan'){const close=app.getByRole('button',{name:'Close',exact:true});if(await close.count())await close.first().click();continue;}
     if(action.type==='speech'){
      await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentWindow.__filmAudioPlaying===true),null,{timeout:10000*slow});
      await wait(dry?1:action.complete?18.3:action.seconds);sceneEvidence.actions.push({type:'speech',complete:!!action.complete});continue;
     }
     if(action.type==='scroll'){
      const target=app.locator(action.selector).first();await target.waitFor();const original=await target.evaluate(e=>e.scrollTop);await target.evaluate((e,to)=>new Promise(done=>{const from=e.scrollTop,end=Math.min(to,e.scrollHeight-e.clientHeight),began=performance.now();const step=()=>{const p=Math.min(1,(performance.now()-began)/900);e.scrollTop=from+(end-from)*p*p*(3-2*p);if(p<1)requestAnimationFrame(step);else done();};step();}),action.to);await wait(.3);sceneEvidence.actions.push({type:'scroll',from:original,to:await target.evaluate(e=>e.scrollTop)});continue;
     }
     if(action.type==='olderReview'){
      const card=app.locator('.chat-activity-card').filter({hasText:'Reviewed the employee checklist'});await card.waitFor();await press(card.getByRole('button',{name:'Extra notes'}),'Earlier recap: Extra notes');await wait(1);await press(card.getByRole('button',{name:'Extra notes'}),'Earlier recap: close notes');await press(card.getByRole('button',{name:'Looks right'}),'Earlier recap: Looks right');await card.getByText('Confirmed',{exact:true}).waitFor();continue;
     }
     if(action.type==='suggestions'){
      const root=action.compact?app.locator('.avatar-next-steps'):app.locator('.chat-next-steps');
      await root.waitFor();const first=root.getByRole('button',{name:/Mark done|Mark task done/}).first();await press(first,'Mark done');
      await press(root.getByRole('button',{name:/Edit/}).first(),'Edit new task');const edit=root.locator('input').first();await edit.fill('Publish the recovery checklist');await press(root.getByRole('button',{name:/Save|Add task/}).first(),'Save title / Add task');
      const add=root.getByRole('button',{name:'Add task',exact:true});if(await add.count())await press(add.first(),'Add task');
      await press(root.getByRole('button',{name:'Skip',exact:true}).last(),'Skip remaining suggestion');await wait(1);continue;
     }
     await press(locate(action),action.label||action.name||action.selector);
    }
    await wait(scene.hold??3);
    if(last){await play({captionOpacity:0,end:1},1100,true);await play({endWave:1},300);await wait(1.7);await play({endWave:0},400);await wait(.8);}
    await page.screenshot({path:resolve(dir,scene.surface+'-outcome.png')});writeFileSync(resolve(dir,scene.surface+'.txt'),await app.locator('#root').innerText());
    if(activeSpeech){activeSpeech.duration=Math.min(activeSpeech.mediaDuration,elapsed()-activeSpeech.at);sceneEvidence.speech.push(activeSpeech);activeSpeech=null;}
    sceneEvidence.duration=elapsed();sceneEvidence.fixtureSnapshot=api.snapshot();
    if(capture){sceneEvidence.capturedFrames=await capture.finish();capture=null;}
    await context.close();
   }
   writeFileSync(resolve(dir,'evidence.json'),JSON.stringify(evidence,null,2));console.log(JSON.stringify({part:part.id,preflight:dry,scenes:evidence.scenes.map(s=>({surface:s.surface,actions:s.actions.length,duration:s.duration})),errors:evidence.errors}));
   assert.equal(evidence.errors.length,0,'No fixture or app errors');assert.equal(evidence.backendCalls.length,0,'No backend contact');
  }catch(error){writeFileSync(resolve(dir,'failure.json'),JSON.stringify({...evidence,error:error.stack},null,2));for(const p of browser.contexts().flatMap(c=>c.pages())){await p.screenshot({path:resolve(dir,'failure.png')}).catch(()=>{});writeFileSync(resolve(dir,'failure.txt'),await p.locator('body').innerText().catch(()=>''));for(const f of p.frames().slice(1)){writeFileSync(resolve(dir,f.url().includes('avatar')?'failure-avatar.txt':'failure-app.txt'),await f.locator('body').innerText().catch(()=>''));}}throw error;}
 }
}finally{if(browser)await browser.close();await server.close();}
