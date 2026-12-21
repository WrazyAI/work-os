// Deterministic preview-only records. Both comparisons and drill-downs use these rows.
const projects = ["checkout", "client portal", "billing", "design system", "reporting", "onboarding", "release", "dashboard"];
const work = ["Reviewed the % changes", "Fixed the % layout", "Updated % documentation", "Verified the % flow", "Published the % notes", "Shared the % mockups", "Added % tests", "Checked % performance"];
export const tools = ["Figma", "VS Code", "Chrome", "Slack"];
export const metrics = ["Tasks completed", "Session time", "Check-ins"];
export const editions = ["Press", "Orbit", "Studio"];
export const fmt = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-US", {...options,timeZone:"UTC"});
export const short = (d:Date)=>fmt(d,{month:"short",day:"numeric"});
export function value(n:number,metric:number) {
  return metric===1 ? Math.floor(n/60)+"h "+String(n%60).padStart(2,"0")+"m" : String(n);
}
export function sample(i:number) {
  const date = new Date(Date.UTC(2026, 8, 13-i, 12));
  const n = [2,3,6,4,7,3,5,1,2,5,3,5,2,6][i] ?? (i*13+Math.floor(i/4))%8;
  const session = n ? (i%7<2?100:300)+i*67%176+n*10 : 0;
  const checkins = n?1+(i+3)%4:0;
  const planned = n? n+(i%3===0?1:0):0;
  const finished = n-(n>1&&i%4===0?1:0);
  const tasks = Array.from({length:n},(_,j)=>work[(j+i)%8].replace("%",projects[(j*3+i)%8]));
  const apps = [36+i%5, 30-i%4, 18, 8].map(p=>Math.floor(p*session/100));
  const notes = ["Reviewed the open issues", "Shared a progress note", "Checked the latest build", "Sent the handoff"].slice(0,checkins).map(t=>t+" · "+projects[i%8]);
  return {date, tasks, apps, notes, planned, finished, numbers:[n,session,checkins],focus:"Finish the "+projects[i%8]+" revisions"};
}
export type Sample = ReturnType<typeof sample>;
export const sum = (days:Sample[],get:(day:Sample)=>number)=>days.reduce((total,d)=>total+get(d),0);
