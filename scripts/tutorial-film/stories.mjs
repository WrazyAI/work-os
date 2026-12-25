const click=(name,extra={})=>({name,...extra});
const press=selector=>({selector});
/** Time to read the screen before the next move. */
const look=seconds=>({type:'look',seconds});
const nav=name=>({selector:`.sidebar-row[aria-label^="${name}"]`,label:name});
const type=(selector,value)=>({type:'fill',selector,value});
const see=text=>({type:'assert',text});
/** Films until setup has turned to this page. */
const upTo=step=>({type:'until',selector:`.a2[data-step="${step}"]`});
const settings=name=>({selector:`.settings-nav-item:has-text("${name}")`,label:name});
const option=(group,index)=>({selector:`[role="radiogroup"][aria-label="${group}"] [role="radio"]:nth-child(${index})`,label:group});

/**
 * The ten short lessons, in the order of a working day. Each one drives the
 * real companion, so a renamed control stops the take instead of filming
 * something that is no longer true.
 */
export const stories={
 'getting-set-up':{moment:'setup',label:'Getting set up',title:'Four parts.<br>One workday.',promise:'From connecting your workspace to opening My Day.',url:'/?scenario=first_launch',preview:true,filmClock:true,ready:'.a2-start .b-main',hide:'.a2-resumed',end:'You’re set up.',next:'From here on, Work OS opens on My Day.',scenes:[
  {title:'Connect your workspace',copy:'Your browser opens so you can sign in. The film skips that part.',position:'bottom-left',actions:[look(2.6),click('Connect workspace',{hold:.4}),upTo('you')],hold:.1},
  {title:'Check that it’s you',copy:'Your name, email and role come from your workspace.',position:'top-left',actions:[look(3),click('Place it',{hold:.2}),upTo('work')],hold:.1},
  {title:'Say what you work on',copy:'Choose what you mostly do. Your official role stays the same.',position:'top-left',actions:[look(1.8),click('Frontend',{hold:1.2}),click('Place it',{hold:.2}),upTo('week')],hold:.1},
  {title:'Check your working hours',copy:'They go to an administrator as a proposal.',position:'bottom-left',actions:[look(3.4),click('Place it',{hold:.2}),upTo('privacy')],hold:.1},
  {title:'Read how your screen is used',copy:'What is collected, how long it is kept and what is left out.',position:'bottom-left',hold:5},
  {title:'Agree when you’re ready',copy:'Nothing is accepted until you tick the box yourself.',position:'bottom-left',actions:[{selector:'.a2-consent i',label:'I agree'},{selector:'.a2-sheet:not(.is-leaving) footer .b-main',label:'Finish'},upTo('ready')],hold:1.6},
  {title:'Open My Day',copy:'What you put together becomes the real page.',position:'bottom-right',actions:[click('Open My Day',{hold:.4}),{type:'gone',selector:'.a2'}],hold:2.6},
 ]},
 settings:{moment:'setup',label:'Making Work OS yours',title:'Small changes.<br>A better fit.',promise:'Check your details, then set the text and Otto to a size you like.',url:'/?offline&guides=seen',end:'Comfortable already.',next:'Appearance choices apply straight away and stay on this device.',scenes:[
  {title:'Open Settings',copy:'It sits at the bottom of the sidebar.',position:'bottom-right',actions:[nav('Settings')]},
  {title:'Read your profile',copy:'Your details are under your name. Looking changes nothing.',position:'bottom-right',actions:[press('.settings-profile-row')],hold:3.4},
  {title:'Go to Appearance',copy:'Theme, text size and Otto’s size live together here.',position:'bottom-right',actions:[settings('Appearance')],hold:2.6},
  {title:'Try larger text',copy:'Medium makes the words 15% bigger.',position:'bottom-left',actions:[option('Text size',2)],hold:3.2},
  {title:'Resize Otto',copy:'Small makes the floating Otto smaller. Your text stays the same.',position:'bottom-left',actions:[option('Mascot size',1)],hold:3},
  {title:'Keep what suits you',copy:'Change your mind whenever you like.',position:'bottom-left',actions:[option('Mascot size',2),option('Text size',1)],hold:2.6},
 ]},
 'clock-in-out':{moment:'morning',label:'Clocking in and out on Windows',title:'Start. Pause.<br>Finish on time.',promise:'One shift, from the first click to the last.',url:'/?offline&day=real&seed=scheduled&guides=seen',end:'That’s your shift.',next:'On a Mac, clock in and out with Worktivity. Work OS follows along.',scenes:[
  {title:'Clock in from My Day',copy:'Check today’s schedule first, then choose Clock in.',position:'bottom-right',actions:[click('Clock in')],hold:1.4},
  {title:'Starting late? You’ll see a note',copy:'You’re already clocked in, and it doesn’t ask for a reason.',position:'top-left',actions:[see('You clocked in late today'),click('Got it'),see('Pause')],hold:3},
  {title:'Pause for a break',copy:'Wait for the status to change before you step away.',position:'bottom-right',actions:[click('Pause'),see('Resume')],hold:2.8},
  {title:'Resume when you’re back',copy:'Your shift carries on from where it stopped.',position:'bottom-right',actions:[click('Resume'),see('Pause')],hold:2.8},
  {title:'Clock out and confirm',copy:'It asks once, so one stray click can’t end your day.',position:'bottom-left',actions:[click('Clock out'),press('[role="alertdialog"] button:has-text("Clock out")')],hold:3.4},
 ]},
 'plan-your-day':{moment:'morning',label:'Planning your day',title:'Say it your way.<br>Get a plan back.',promise:'Write what matters today. Read the draft. Confirm it when it’s right.',service:'lesson',now:'2026-11-04T14:12:00Z',url:'/?token=demonstration-only&guides=seen',end:'Today has a direction.',next:'Your plan is waiting on My Day whenever you need it.',scenes:[
  {title:'Start from your focus',copy:'Press the focus line on My Day.',subject:'.day-focus-copy',position:'bottom-right',actions:[press('.day-focus-copy')]},
  {title:'Write it like you’d say it',copy:'A sentence or two is plenty.',subject:'.planning-session',position:'top-left',actions:[type('.planning-session textarea','Finish the recovery-state review, then publish the employee checklist.')]},
  {title:'Ask for a draft',copy:'Build my plan turns your note into work you can check.',position:'bottom-left',actions:[click('Build my plan'),see('Confirm my day')],hold:2.8},
  {title:'Read it before you agree',copy:'Fix anything that isn’t right. It’s still only a draft.',subject:'.planning-session',position:'top-left',hold:4},
  {title:'Confirm your day',copy:'This saves the plan. It doesn’t clock you in.',position:'bottom-right',actions:[click('Confirm my day',{hold:2.4}),click('OK')],hold:2.6},
 ]},
 tasks:{moment:'morning',label:'Adding and completing work',title:'Write it down.<br>Tick it off.',promise:'Add a task, find it again and mark it done.',service:'lesson',now:'2026-11-04T14:35:00Z',url:'/?token=demonstration-only&guides=seen',end:'One less thing.',next:'Finished work stays on your record and is ready for your report.',scenes:[
  {title:'Open Tasks',copy:'My day shows today. All tasks shows everything.',position:'bottom-right',actions:[nav('Tasks'),{selector:'[role="tab"]:has-text("All tasks"), .task-tabs button:has-text("All tasks"), button:has-text("All tasks")',label:'All tasks'}],hold:1.8},
  {title:'Add a task',copy:'Give it a name you’ll recognize next week.',position:'bottom-right',actions:[click('Add task'),type('textarea[aria-label="Task title"]','Publish the getting-started checklist')],hold:1.4},
  {title:'Say what done looks like',copy:'One line now saves a question later.',position:'bottom-right',actions:[type('textarea.task-draft-notes','Installation, sign-in and the first daily plan are all checked.'),click('Create task')],hold:3},
  {title:'Find it again',copy:'Search narrows the list. It doesn’t change your tasks.',position:'bottom-right',actions:[click('Search tasks'),{type:'typeFocused',value:'getting-started'}],hold:2.8},
  {title:'Mark it done',copy:'Tick the task once the work is really finished.',position:'bottom-left',actions:[{type:'key',key:'Escape'},{selector:'.task-record:has-text("getting-started") .task-check, .task-record:has-text("getting-started") button[aria-label^="Complete"], .task-record:has-text("getting-started") input[type="checkbox"]',label:'Complete the task'}],hold:3.4},
 ]},
 'companion-chat':{moment:'midday',label:'Working with floating Otto',title:'There when<br>you need it.',promise:'Open Otto beside your work, check your tasks and tuck it away again.',url:'/?window=avatar&avatar-fixture=multi-select-scroll',preview:true,floating:true,ready:'.avatar-panel',end:'Otto stays close.',next:'Click it any time to pick up the same conversation.',scenes:[
  {title:'Tuck Otto away',copy:'Collapse the window and only Otto stays on your desktop.',position:'bottom-left',actions:[click('Collapse companion')],hold:2.6},
  {title:'Click to bring it back',copy:'Your conversation is just as you left it.',position:'bottom-left',actions:[press('.avatar-orb')],hold:2.6},
  {title:'Fold and unfold your tasks',copy:'The task card opens when you want the whole list.',position:'top-left',scrollWithin:{selector:'.avatar-chat',to:0},actions:[click('Pending tasks: hide task list'),click('Pending tasks: show task list')],hold:2.6},
  {title:'Pick what you finished',copy:'Selecting a task doesn’t complete it yet.',position:'bottom-left',actions:[press('.chat-task-row .chat-task-check')],hold:2.8},
  {title:'Check before it changes',copy:'Otto shows what it will do and waits for your answer.',position:'top-left',actions:[click('Mark selected done')],hold:4},
  {title:'Back to work',copy:'Collapsing never signs you out.',position:'bottom-left',actions:[click('Collapse companion')],hold:2.6},
 ]},
 'activity-recaps':{moment:'midday',label:'Reviewing your activity',title:'Here’s what I saw.<br>Is that right?',promise:'Read Otto’s recap, look at what it’s based on, then have the last word.',url:'/?window=avatar&avatar-fixture=recap-live',preview:true,floating:true,ready:'.avatar-orb',end:'You have the last word.',next:'A recap describes your activity. It never marks work as done.',scenes:[
  {title:'Open the recap',copy:'Choose View when Otto offers one.',position:'bottom-left',actions:[press('.avatar-bubble-more')],hold:1.8},
  {title:'Read what Otto noticed',copy:'A headline, then the details in order.',position:'bottom-left',scrollWithin:{selector:'.avatar-chat',to:'bottom'},hold:4.4},
  {title:'See what it wasn’t sure about',copy:'Extra notes lists the gaps and guesses.',position:'top-left',actions:[click('Extra notes'),{type:'scrollWithin',selector:'.avatar-chat',to:'bottom'}],hold:3.4},
  {title:'Look at the evidence',copy:'Every recap shows the screenshots and events behind it.',position:'bottom-left',actions:[{selector:'button[aria-label^="Evidence:"]',label:'Evidence'}],hold:3.4},
  {title:'Check who did what',copy:'“You” marks your own actions, apart from what followed them.',position:'top-left',scrollWithin:{selector:'.avatar-chat',to:'bottom'},actions:[{type:'assertViewport',selector:'.chat-activity-github'}],hold:3.8},
  {title:'Say it looks good',copy:'Or choose Edit and correct it in your own words.',position:'bottom-left',actions:[{selector:'button[aria-label^="Evidence:"]',label:'Evidence'},press('.chat-activity-confirm')],hold:4},
 ]},
 'eod-draft':{moment:'evening',label:'Drafting your end-of-day report',title:'Your day,<br>already written up.',promise:'Start from what Work OS recorded, then make it sound like you.',service:'eod-draft',url:'/?token=demonstration-only&guides=seen',end:'Still only a draft.',next:'Nobody else sees it until you choose to send it.',scenes:[
  {title:'Open EOD Review',copy:'Your report is ready near the end of your shift.',position:'bottom-right',actions:[nav('EOD Review'),{type:'assertSelector',selector:'.eod-guided-card'}],hold:2.4},
  {title:'Start with what you finished',copy:'Otto filled this in from your day. Add anything it missed.',position:'bottom-left',actions:[press('.eod-desk-suggest-toggle'),press('.eod-desk-chip')],hold:2.6},
  {title:'See where it came from',copy:'Evidence lists the tasks, recaps and GitHub work behind the draft.',position:'bottom-left',actions:[press('.eod-evidence-launcher')],hold:3.4},
  {title:'Add what’s still open',copy:'Correct a line, remove it or write a new one.',position:'bottom-left',actions:[click('Close evidence'),click('Continue to in progress',{exact:false})],hold:2.6},
  {title:'Choose tomorrow’s start',copy:'One clear line is enough.',position:'bottom-left',actions:[click('Continue to next',{exact:false})],hold:2.6},
  {title:'Let Otto write the summary',copy:'It uses your three lists. You can still edit every word.',position:'bottom-left',actions:[click('Review report',{exact:false}),{type:'assertSelector',selector:'.eod-guided-submit:not([disabled])'}],hold:5},
 ]},
 'eod-submit':{moment:'evening',label:'Submitting your report',title:'One last read.<br>Then you’re done.',promise:'Check the summary, look at the evidence and send your day.',service:'eod-written',url:'/?token=demonstration-only&guides=seen',end:'Sent. Go home.',next:'In the connected app, your manager gets the report now.',scenes:[
  {title:'Open your report',copy:'Choose EOD Review, then go straight to Review.',position:'bottom-left',actions:[nav('EOD Review'),{type:'assertSelector',selector:'.eod-guided-card'},press('.eod-guided-steps li:last-child button')],hold:3},
  {title:'Read it once more',copy:'Is this how you’d describe your day?',position:'bottom-left',hold:4},
  {title:'Check the evidence',copy:'Open it if something looks off.',position:'bottom-left',actions:[press('.eod-evidence-launcher')],hold:3.2},
  {title:'Submit for review',copy:'You get one more look before it goes.',position:'bottom-left',actions:[click('Close evidence'),press('.eod-guided-submit')],hold:3.2},
  {title:'Send it',copy:'Only this button sends the report.',position:'top-right',actions:[press('.eod-guided-dialog-primary'),{type:'assertSelector',selector:'#eod-submitted-heading'}],hold:4.4},
 ]},
 insights:{moment:'evening',label:'Reading your insights',title:'Step back.<br>See the week.',promise:'Look at a day, a week or a month, then open the detail behind it.',service:'lesson',url:'/?token=demonstration-only&guides=seen',end:'It’s a record, not a score.',next:'Use it to remember what happened, not to rank it.',scenes:[
  {title:'Open Insights',copy:'It’s in the sidebar, below your report.',position:'bottom-right',actions:[nav('Insights')]},
  {title:'Start with today',copy:'One day, with its tasks and check-ins.',position:'bottom-left',actions:[click('Today')],hold:2.8},
  {title:'Widen it to a week',copy:'The totals and the chart change together.',position:'bottom-left',actions:[click('7 days')],hold:2.8},
  {title:'Then a month',copy:'Good for remembering, not for scoring.',position:'bottom-left',actions:[click('30 days')],hold:3},
  {title:'Read further down',copy:'Your plan, your rhythm and the sources behind them.',scroll:560,position:'bottom-left',hold:3.4},
  {title:'Open the daily breakdown',copy:'The exact numbers for each day.',position:'bottom-left',actions:[click('Daily breakdown',{exact:false})],hold:4.2},
 ]},
};
