const click=(name,extra={})=>({type:'click',name,...extra});
const fill=(selector,value)=>({type:'fill',selector,value});
const see=text=>({type:'assert',text});
const openApp={type:'click',selector:'.conversation-launcher'};
const recaps=[openApp,click('Recaps',{role:'tab',exact:false})];
const ask=value=>[{type:'click',selector:'.avatar-orb'},fill('textarea[aria-label="Share an update or instruct the assistant"]',value),click('Send update')];
const appAsk=value=>[openApp,fill('textarea[aria-label="Share an update or add a task"]',value),click('Review update type')];
const sendReport=[{type:'assertSelector',selector:'.eod-guided-card'},{type:'click',selector:'.eod-guided-steps li:last-child button'},{type:'wait',seconds:1.6},{type:'click',selector:'.eod-guided-submit:not([disabled])',label:'Submit for review'},{type:'click',selector:'.eod-guided-dialog-primary',label:'Send report'},{type:'assertSelector',selector:'#eod-submitted-heading'}];
/** `headline` is the title card; `title` is the chapter name on the website. */
export const ottoParts=[
 {id:'workday',title:'Ask about your workday',subtitle:'Otto answers from your own plan, tasks and updates.',headline:'How’s my day<br>going?',moment:'whole',phase:'workday',scenes:[
  {surface:'floating',caption:'Ask about your day',copy:'Click Otto and type it like you’d say it.',actions:[...ask('Summarize my workday so far.'),see('Your focus is to review recovery states')],hold:5},
  {surface:'app',caption:'Or ask from the app',copy:'It’s the same Otto. Asking never changes your work.',actions:[...appAsk('Summarize my workday so far.'),see('Your focus is to review recovery states')],hold:5},
 ]},
 {id:'unfinished',title:'Find what is still unfinished',subtitle:'Ask, look through the list, then choose your next move.',headline:'What’s<br>still open?',moment:'whole',phase:'workday',scenes:[
  {surface:'floating',caption:'Ask what’s left',copy:'You get the actual list, not a description of it.',actions:[...ask('What tasks have I yet to complete?'),see('Pending tasks'),click('Pending tasks: hide task list'),click('Pending tasks: show task list')],hold:4},
  {surface:'app',caption:'See the same list in the app',copy:'Looking at a task never marks it done.',actions:[...appAsk('What tasks have I yet to complete?'),see('Pending tasks'),click('Pending tasks: hide task list'),click('Pending tasks: show task list')],hold:4},
 ]},
 {id:'agenda',title:'Start with a clear plan',subtitle:'Otto asks. You decide what goes into the day.',headline:'Today is for<br>what matters.',moment:'morning',now:'2026-11-04T14:06:00Z',phase:'agenda',scenes:[
  {surface:'floating',caption:'Take the nudge',copy:'Set today’s goal opens your plan in the app.',actions:[{type:'wait',seconds:2},click("Set today's goal"),{type:'handoff',event:'work-os://avatar-open-plan'},fill('.planning-session textarea','Review recovery states and publish the employee checklist.'),click('Build my plan'),see('Confirm my day'),click('Confirm my day'),see('OK')],hold:2},
  {surface:'app',alternate:true,caption:'Or start it in the app',copy:'Read the draft before you confirm it.',actions:[{type:'closePlan'},...recaps,fill('#daily-focus-input','Review recovery states and publish the employee checklist.'),click('Apply goal'),click('Build my plan'),see('Confirm my day'),click('Confirm my day')],hold:2},
 ]},
 {id:'listen',title:'Listen to your recap',subtitle:'Hear what Otto noticed, without opening anything.',headline:'Have a<br>listen.',moment:'midday',phase:'recap',scenes:[
  {surface:'floating',caption:'Press Listen',copy:'Otto reads the recap aloud and lights up each line.',actions:[{type:'click',selector:'.avatar-bubble-listen'},{type:'speech',complete:true}],hold:1},
  {surface:'app',caption:'Listen in the app too',copy:'Find it under Recaps. Stop whenever you like.',actions:[...recaps,click('Listen to',{exact:false}),{type:'speech',seconds:5},click('Stop reading',{exact:false})],hold:1},
 ]},
 {id:'confirm',title:'Confirm without opening chat',subtitle:'One small answer, right where the recap arrives.',headline:'Sounds right?<br>Say so.',moment:'midday',phase:'recap',scenes:[
  {surface:'floating',caption:'Confirm it on the spot',copy:'This saves your answer. It doesn’t change any tasks.',actions:[{type:'click',selector:'.avatar-bubble-confirm'},see('Next steps'),{type:'assertCollapsed'}],hold:4},
  {surface:'app',alternate:true,caption:'Or read the notes first',copy:'Extra notes shows what Otto wasn’t sure about.',actions:[...recaps,click('Extra notes'),see('publication check'),click('Extra notes'),click('Looks right'),see('Confirmed')],hold:4},
 ]},
 {id:'next-steps',title:'Decide what comes next',subtitle:'Otto suggests. Nothing changes until you choose.',headline:'So,<br>what’s next?',moment:'midday',phase:'next-steps',scenes:[
  {surface:'floating',seedNextSteps:true,caption:'Answer one at a time',copy:'Mark one done, reword one, skip the rest.',actions:[see('Next steps'),{type:'suggestions',compact:true},{type:'assertCollapsed'}],hold:3},
  {surface:'app',alternate:true,seedNextSteps:true,caption:'Same choices in the app',copy:'Each suggestion waits for its own answer.',actions:[openApp,{type:'suggestions',compact:false}],hold:3},
 ]},
 {id:'history',title:'Catch an earlier recap',subtitle:'Missed one while you were busy? It’s still there.',headline:'Missed it?<br>It waited.',moment:'evening',phase:'history',scenes:[
  {surface:'floating',caption:'Look under Recaps',copy:'Anything you haven’t reviewed is waiting there.',actions:[{type:'click',selector:'.avatar-orb'},click('Recaps',{role:'tab',exact:false}),{type:'scroll',selector:'.avatar-chat',to:600},{type:'olderReview'},click('View in app'),{type:'handoff',event:'work-os://avatar-open-focus'}],hold:2},
  {surface:'app',alternate:true,caption:'In the app, it’s Recaps too',copy:'Your recent activity sits below today’s goal.',actions:[...recaps,{type:'scroll',selector:'.goal-composer-panel',to:500},{type:'olderReview'}],hold:4},
 ]},
 {id:'eod',title:'Close the day with your EOD',subtitle:'From Otto’s reminder to a report that’s really sent.',headline:'One last thing,<br>then home.',moment:'evening',phase:'eod',scenes:[
  {surface:'floating',caption:'Follow the reminder',copy:'It opens your report. You still press send yourself.',actions:[{type:'wait',seconds:2},click('Open EOD review'),{type:'handoff',event:'work-os://avatar-open-eod'},...sendReport],hold:4},
  {surface:'app',alternate:true,caption:'Check your earlier days',copy:'All EODs shows what was sent and what needs a change.',actions:[{type:'click',role:'button',name:'EOD Review',exact:false},...sendReport,click('All EODs'),see('Earlier days'),see('Changes requested')],hold:5},
 ]},
];
export const REQUIRED_OTTO_ACTIONS={
 workday:['Send update','Review update type'],
 unfinished:['Pending tasks: show task list'],
 agenda:["Set today's goal",'Build my plan','Confirm my day'],
 listen:['avatar-bubble-listen','Listen to'],
 confirm:['avatar-bubble-confirm','Looks right'],
 'next-steps':['Mark done','Add task','Skip remaining suggestion'],
 history:['View in app','Earlier recap: Looks right'],
 eod:['Open EOD review','Submit for review','Send report','All EODs'],
};
export const REQUIRED_OTTO_ASSERTIONS={eod:['Earlier days','Changes requested']};

export function validateOttoTake(take) {
 if(take.preflight)throw Error('Cannot publish a preflight');
 if(take.parts?.length!==8)throw Error('The film needs all eight parts');
 if(take.backendCalls?.length||take.errors?.length)throw Error('Unsafe or failed capture');
 for(const part of take.parts){
  if(part.scenes?.length!==2||part.scenes[0].surface!=='floating'||part.scenes[1].surface!=='app')throw Error('Missing paired surface: '+part.id);
  if(!part.scenes.every(s=>s.actions.some(a=>a.type==='click')))throw Error('Missing real click: '+part.id);
  const labels=part.scenes.flatMap(s=>s.actions.map(a=>String(a.label??'')));
  for(const required of REQUIRED_OTTO_ACTIONS[part.id]??[])if(!labels.some(label=>label.includes(required)))throw Error(`Missing approved action ${required}: ${part.id}`);
  const texts=part.scenes.flatMap(s=>s.actions.filter(a=>a.type==='assert').map(a=>String(a.text??'')));
  for(const required of REQUIRED_OTTO_ASSERTIONS[part.id]??[])if(!texts.includes(required))throw Error(`Missing approved outcome ${required}: ${part.id}`);
 }
 const voice=take.parts.find(p=>p.id==='listen');
 if(!voice.scenes.every(s=>s.speech?.some(a=>a.duration>1)))throw Error('Missing audible paired recap speech');
}
