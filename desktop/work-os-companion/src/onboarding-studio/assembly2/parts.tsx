import type { CSSProperties, PointerEvent } from "react";
import { ArrowUpRight, Bell, BellOff, Check, Gauge, LayoutDashboard, ListChecks, MessageSquareText, Mic, Settings, SquarePen } from "lucide-react";
import mark from "../../assets/work-os-mark.png";
import { StudioOtto } from "../../StudioOtto";
import { guilloche, range } from "../art";
import { DAY_NAMES, clock, clockText, daysText, hoursText, initials, minutes, shiftLength, type Journey } from "../journey";
import { hole, PART_IDS, RAIL, type Layout, type PartId, type Rect } from "./geometry";
import { ToolIcon } from "./tools";

/** The kit: real pieces of My Day, drawn from the answers as they change. */
const SAMPLE: Record<string, string> = {
  engineering: "Review the open pull request", "people-finance": "Confirm this month’s payroll dates", design: "Share the first screens for review", marketing: "Publish the launch article",
  sales: "Follow up with Tuesday’s leads", support: "Close the oldest open ticket", operations: "Update the supplier checklist", "customer-service": "Reply to waiting customers", custom: "Pick your first piece of work",
};
const RING = guilloche({ r: 58, wave: 20, petals: 16 }), SEAL = guilloche({ r: 9, wave: 5, petals: 14, points: 260 });
const BARS = range(15).map((i) => `M${i * 4} 0h${i % 3 ? 1.4 : 2.6}v14h${i % 3 ? -1.4 : -2.6}Z`).join("");
export const PART_NAME: Record<PartId, string> = { you: "Name tag", work: "First ticket", week: "Shift", privacy: "Otto’s corner" };

/** Hours are dragged on the card itself. The sheet beside it has the same
 *  controls as ordinary fields, so nothing depends on dragging. */
export interface HoursDrag { onHour: (hour: number | null) => void; onTip: (by: number) => void }
function dragHours(event: PointerEvent<HTMLElement>, grip: "start" | "end" | "both", j: Journey, { onHour, onTip }: HoursDrag) {
  if (event.button || j.submitting) return;
  event.stopPropagation(); event.preventDefault();
  const node = event.currentTarget, bar = node.closest<HTMLElement>(".a2-bar")!;
  const start = minutes(j.form.start) ?? 540, end = minutes(j.form.end) ?? 1020, from = event.clientX;
  const span = bar.getBoundingClientRect().width || 1;
  let last = 0;
  node.setPointerCapture(event.pointerId);
  const move = (at: globalThis.PointerEvent) => {
    const by = Math.round((((at.clientX - from) / span) * 1440) / 15) * 15;
    if (by === last) return;
    onTip((by - last) * 0.5); last = by;
    const a = grip === "end" ? start : start + by, b = grip === "start" ? end : end + by;
    if (clock(a) === clock(b)) return;
    j.patch({ start: clock(a), end: clock(b) });
    onHour((grip === "end" ? b : grip === "start" ? a : (a + b) / 2) / 60);
  };
  const done = () => { node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", done); node.removeEventListener("pointercancel", done); onHour(null); };
  node.addEventListener("pointermove", move); node.addEventListener("pointerup", done); node.addEventListener("pointercancel", done);
}

export function PartFace({ id, j, live, hours }: { id: PartId; j: Journey; live: boolean; hours: HoursDrag }) {
  const { form, workspace, archetype } = j;
  // A role described by hand has no sample task, so its own first detail is one.
  const sample = form.archetypeId === "custom" ? form.items.find((item) => item.kind === "responsibility" && item.label.length <= 34)?.label : undefined;
  if (id === "you") return <div className="a2-tag"><i className="a2-tag-slot" /><div><b style={{ "--n": Math.max(9, form.name.length) } as CSSProperties}>{form.name || "Your name"}</b><small>{workspace.role ?? "Role not set yet"}</small></div><span className="a2-avatar">{initials(form.name)}</span></div>;
  if (id === "work") return <div className="a2-ticket"><header><b><Check size={16} strokeWidth={4} />Up next</b><span>Sample</span></header>
    <p><i /><b>{sample ?? SAMPLE[form.archetypeId] ?? "Your first task goes here"}</b>{archetype && <span key={archetype.id} className="a2-ticket-tool"><ToolIcon id={archetype.id} /></span>}</p>
    <footer><svg viewBox="0 0 60 14" aria-hidden="true"><path d={BARS} /></svg><span>{archetype ? (form.specialtyIds.length ? [...archetype.specialties, ...form.offered].filter((entry) => form.specialtyIds.includes(entry.id)).map((entry) => entry.name).join(", ") : form.customRole || archetype.name) : "Pick your kind of work"}</span></footer></div>;
  if (id === "week") return <Shift j={j} live={live} hours={hours} />;
  const out = form.exclusions.split(",").map((entry) => entry.trim()).filter(Boolean);
  return <div className="a2-corner"><div className="a2-slip"><header><b>Afternoon recap</b><span>Sample</span></header>
      <div>{range(3).map((i) => { const cut = i === 2 && out.length > 0; return <figure key={i} data-out={cut || undefined}><svg viewBox="0 0 120 62" aria-hidden="true"><path className="a" d="M0 0h120v62H0Z" /><path className="b" d={i === 0 ? "M8 8h30v46H8ZM46 10h60v6H46ZM46 22h48v6H46ZM46 34h54v6H46Z" : i === 1 ? "M8 8h104v11H8ZM8 26h48v28H8ZM64 26h48v28H64Z" : "M14 12h92v7H14ZM14 26h70v7H14ZM14 40h84v7H14Z"} /></svg><figcaption>{cut ? out[0] : "Blurred"}</figcaption></figure>; })}</div></div>
    <div className="a2-launch"><span><StudioOtto crop="head" ariaLabel="Otto" /></span><div>{j.scenario.attendance === "active" || j.scenario.attendance === "paused" ? <><b>Share an update</b><small>Otto is ready when you are</small></> : <><b>Add a task</b><small>Chat with Otto about it</small></>}</div><i><ArrowUpRight size={17} /></i></div></div>;
}

function Shift({ j, live, hours }: { j: Journey; live: boolean; hours: HoursDrag }) {
  const { form } = j, length = shiftLength(form), start = minutes(form.start), end = minutes(form.end), flexible = form.arrangement === "flexible";
  const set = !flexible && start !== null && end !== null;
  const on = (slot: number) => { const at = slot * 30 + 15; return set && (end > start ? at >= start && at < end : at >= start || at < end); };
  const grip = (kind: "start" | "end", at: number) => <i key={kind} className="a2-grip" data-kind={kind} style={{ left: `${(at / 1440) * 100}%` }} onPointerDown={(event) => dragHours(event, kind, j, hours)} />;
  return <div className="a2-shift" data-flex={flexible || undefined}><header><svg viewBox="-15 -15 30 30" aria-hidden="true"><path d={SEAL} /></svg><b>Your shift</b>{form.voice && <Mic size={15} />}{form.notifications ? <Bell size={15} /> : <BellOff size={15} />}</header>
    <strong>{flexible ? "Flexible" : length ? hoursText(length) : "No hours yet"}</strong>
    <div className="a2-bar" data-live={(live && set) || undefined}>{range(48).map((slot) => <i key={slot} data-on={on(slot) || undefined} onPointerDown={live && on(slot) ? (event) => dragHours(event, "both", j, hours) : undefined} />)}{live && set && <>{grip("start", start)}{grip("end", end)}</>}</div>
    <p>{flexible ? "No start, end or target" : set ? <><span>{clockText(start)}</span><span>{clockText(end)}</span></> : "Add a start and an end"}</p>
    <ul>{[1, 2, 3, 4, 5, 6, 0].map((day) => <li key={day} data-on={form.days.includes(day) || undefined} onPointerDown={live ? (event) => { event.stopPropagation(); j.toggle("days", day); } : undefined}>{DAY_NAMES[day]![0]}</li>)}</ul>
    <small>{form.days.length ? daysText(form.days).replace(/^e/, "E") : "No days yet"}</small></div>;
}

const at = (r: Rect): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const round = ({ x, y, w, h }: Rect, r = 14) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;

const title = ({ title: { x, y, size } }: Layout): CSSProperties => ({ left: x, top: y, fontSize: size });

/** The app's sidebar as it is folded, first as a drawing and then in paper. It is
 *  a likeness, not the component, because the real one turns into a bottom bar in
 *  a small window and takes the keyboard. My Day lights up with the first ticket. */
const ROWS = { chat: SquarePen, day: LayoutDashboard, tasks: ListChecks, eod: MessageSquareText, insights: Gauge }, FOOT = { bell: Bell, settings: Settings };
export function Rail({ rects, name = "", lit, drawn }: { rects: Layout; name?: string; lit?: boolean; drawn?: boolean }) {
  const { rail } = rects, rows = [...Object.entries(ROWS).map(([id, Icon]) => ({ id, Icon, top: rail.rows[id as keyof typeof ROWS] })), ...Object.entries(FOOT).map(([id, Icon]) => ({ id, Icon, top: rects.height - rail.foot[id as keyof typeof FOOT] }))];
  return <div className="a2-rail" data-drawn={drawn || undefined} style={{ width: RAIL.w, height: rects.height }}>
    {drawn ? <i className="a2-rail-mark" style={{ top: rail.mark }} /> : <img className="a2-rail-mark" src={mark} alt="" style={{ top: rail.mark }} />}
    {rows.map(({ id, Icon, top }, n) => <i key={id} data-row={id} data-on={(id === "day" && lit) || undefined} style={{ top, height: rail.tall, "--n": n } as CSSProperties}><Icon size={18} strokeWidth={drawn ? 2.4 : 1.8} /></i>)}
    {rail.rule && <hr style={{ top: rail.rule }} />}<hr style={{ top: rects.height - rail.line, left: 13, width: 41 }} />
    <b data-on={rects.onShift || undefined} style={{ top: rects.height - rail.foot.person }}>{drawn ? "" : initials(name)}</b></div>;
}

/** The unbuilt page, in the order Otto draws it. */
export function drawing(rects: Layout) {
  const { width: w, height: h, focus, list } = rects;
  return [`M${w - 1} 19V${h - 19}Q${w - 1} ${h - 1} ${w - 19} ${h - 1}H19Q1 ${h - 1} 1 ${h - 19}V19Q1 1 19 1H${w - 19}Q${w - 1} 1 ${w - 1} 19`, `M${RAIL.w} 1V${h - 1}`, round(hole(rects, "work")), `M${list.x} ${list.y + 26}h${list.w}M${list.x} ${list.y + 88}h${list.w}`, round(hole(rects, "you"), 26), round(hole(rects, "week")), round(focus), round(hole(rects, "privacy"), 18)];
}
export function Drawing({ rects, refs }: { rects: Layout; refs: (index: number, node: SVGPathElement | null) => void }) {
  const { width: w, height: h, parts, rightX, rightW } = rects, y = parts.work.y + parts.work.h;
  return <><svg className="a2-drawing" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      {drawing(rects).map((d, i) => <path key={i} ref={(node) => refs(i, node)} d={d} pathLength={1} />)}
      <g className="a2-dims"><path d={`M${parts.work.x} ${y + 10}h${parts.work.w}m-7 -4l7 4l-7 4M${parts.work.x + 7} ${y + 6}l-7 4l7 4M${rightX - 11} 84V${h - 100}`} /></g></svg>
    <Rail rects={rects} drawn />
    <b className="a2-title is-drawn" style={title(rects)}>My Day</b>
    <small className="a2-note" style={{ left: rects.mainX + parts.work.w / 2 - 30, top: y - 2 }}>{Math.round(parts.work.w)}</small>
    <small className="a2-note" style={{ left: rightX + rightW - 118, top: rects.focus.y + 14 }}>Today’s focus</small></>;
}

/** What each part brings with it: its area of the page, printed. */
export function Printed({ id, rects }: { id: PartId; rects: Layout }) {
  const { focus, list } = rects;
  if (id === "you") return <b className="a2-title" style={title(rects)}>My Day</b>;
  if (id === "work") return <div className="a2-list" style={at(list)}><b>First moves</b>{range(1).map((i) => <p key={i}><i /><span /></p>)}</div>;
  if (id === "week") return <div className="a2-focus" style={at(focus)}><svg viewBox="-80 -80 160 160" aria-hidden="true"><path d={RING} /></svg><small>Today’s focus</small><b>You write this one each morning.</b></div>;
  return null;
}
export { PART_IDS };
