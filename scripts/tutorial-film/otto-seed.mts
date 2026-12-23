import { writeFileSync } from 'node:fs';
import { FILM_NOW } from './otto-fixtures.mjs';
import { applyDayScenario, applyOnboardingScenario, DEFAULT_DEBUG_SCENARIO, insightsFixture } from '../../desktop/work-os-companion/src/scenarios.ts';
// The fixtures describe the film's day, not the day the seed is written.
const Actual=Date,at=Actual.parse(FILM_NOW);
globalThis.Date=class extends Actual{constructor(...args:unknown[]){super(...(args.length?args:[at]) as [number]);}static now(){return at;}} as DateConstructor;
const scenario={...DEFAULT_DEBUG_SCENARIO,enabled:true,dayState:'clocked_in' as const,onboardingState:'complete' as const};
const day=applyDayScenario(null,scenario);
if(!day)throw new Error('The film scenario must produce a day fixture');
// Insights read a full working day, matching the session the data service tells.
const worked={...day,session:{...day.session,clocked_in_at:'2026-11-04T14:00:00Z'},tasks:[
 {id:'i-1',completed:true},{id:'i-2',completed:true},{id:'i-3',completed:true},{id:'i-4',completed:false}],
 signals:{...day.signals,employeeUpdates:2},plan:{...day.plan,status:'confirmed'}} as unknown as typeof day;
// The app's own fixture describes an offline preview; this workspace is online.
const insights=(range:'day'|'7d'|'30d')=>{const data=insightsFixture(worked,range);return {...data,brief:{...data.brief,nextFocus:['Finish the publication check on the employee checklist.']}};};
writeFileSync(process.argv[2],JSON.stringify({day,onboarding:applyOnboardingScenario(null,scenario),insights:insights('7d'),insightsByRange:Object.fromEntries((['day','7d','30d'] as const).map(range=>[range,insights(range)]))}));
