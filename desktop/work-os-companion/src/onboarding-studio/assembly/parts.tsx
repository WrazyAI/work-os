import type { CSSProperties } from "react";
import { Bell, BellOff, Check, Mic } from "lucide-react";
import { guilloche, range } from "../../welcome/art";
import { DAY_NAMES, clockText, daysText, hoursText, initials, minutes, shiftLength, type Journey } from "../journey";
import type { PartId } from "./geometry";

/** The kit: real pieces of My Day, drawn from the answers as they change. */
const SAMPLE: Record<string, string> = {
  engineering: "Review the open pull request", "people-finance": "Confirm this month’s payroll dates", design: "Share the first screens for review", marketing: "Publish the launch article",
  sales: "Follow up with Tuesday’s leads", support: "Close the oldest open ticket", operations: "Update the supplier checklist", "customer-service": "Reply to waiting customers", custom: "Pick your first piece of work",
};
const RING = guilloche({ r: 58, wave: 20, petals: 16 });

export function PartFace({ id, j }: { id: PartId; j: Journey }) {
  const { form, workspace, archetype } = j;
  if (id === "you") return <div className="as-tag"><i className="as-tag-slot" /><span className="as-avatar">{initials(form.name)}</span>
    <div><b style={{ "--n": Math.max(10, form.name.length) } as CSSProperties}>{form.name || "Your name"}</b><small>{workspace.role ?? "Role not set yet"}</small></div></div>;
  if (id === "work") return <div className="as-ticket"><header><b><Check size={15} strokeWidth={4} />Up next</b><span>Sample</span></header>
    <p><i />{SAMPLE[form.archetypeId] ?? "Your first task goes here"}</p>
    <footer><svg viewBox="0 0 60 14" aria-hidden="true"><path d={range(15).map((i) => `M${i * 4} 0h${i % 3 ? 1.4 : 2.6}v14h${i % 3 ? -1.4 : -2.6}Z`).join("")} /></svg><span>{archetype ? (form.specialtyIds.length ? archetype.specialties.filter((entry) => form.specialtyIds.includes(entry.id)).map((entry) => entry.name).join(", ") : form.customRole || archetype.name) : "Pick your kind of work"}</span></footer></div>;
  if (id === "week") {
    const length = shiftLength(form), start = minutes(form.start), end = minutes(form.end), flexible = form.arrangement === "flexible";
    const on = (hour: number) => { const at = hour * 60 + 30; return !flexible && start !== null && end !== null && (end > start ? at >= start && at < end : at >= start || at < end); };
    return <div className="as-shift"><header><i /><b>Your shift</b>{form.voice && <Mic size={15} />}{form.notifications ? <Bell size={15} /> : <BellOff size={15} />}</header>
      <strong>{flexible ? "Flexible" : length ? hoursText(length) : "No hours yet"}</strong>
      <div className="as-shift-bar">{range(24).map((hour) => <i key={hour} data-on={on(hour) || undefined} />)}</div>
      <p>{flexible ? "No start, end or target" : start !== null && end !== null ? `${clockText(start)} to ${clockText(end)}` : "Add a start and an end"}</p>
      <ul>{[1, 2, 3, 4, 5, 6, 0].map((day) => <li key={day} data-on={form.days.includes(day) || undefined}>{DAY_NAMES[day]![0]}</li>)}</ul>
      <small>{form.days.length ? daysText(form.days).replace(/^e/, "E") : "No days yet"}</small></div>;
  }
  const out = form.exclusions.split(",").map((entry) => entry.trim()).filter(Boolean).slice(0, 2);
  return <div className="as-recap"><header><b>Afternoon recap</b><span>Sample</span></header>
    <div className="as-shots">{range(3).map((i) => <figure key={i} data-out={(i === 2 && out.length > 0) || undefined}><svg viewBox="0 0 120 74" aria-hidden="true"><path className="a" d="M0 0h120v74H0Z" /><path className="b" d={i === 0 ? "M8 10h30v54H8ZM46 12h60v6H46ZM46 24h48v6H46ZM46 36h54v6H46Z" : i === 1 ? "M8 10h104v12H8ZM8 30h48v34H8ZM64 30h48v34H64Z" : "M14 14h92v8H14ZM14 28h70v8H14ZM14 42h84v8H14Z"} /></svg><figcaption>{i === 2 && out.length ? out.join(", ") : "Blurred sample"}</figcaption></figure>)}</div>
    <p>Otto drafts this from your activity. You confirm it or change it.</p></div>;
}

/** What is already printed on the board before anyone starts. */
export function Printed({ rects }: { rects: ReturnType<typeof import("./geometry").layout> }) {
  const at = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: x, top: y, width: w, height: h });
  const { focus, mainX, rightX, rightW, height } = rects;
  return <><div className="as-rail" style={at(0, 0, 68, height)}>{[20, 100, 146, 192, 238].map((y, i) => <i key={y} data-on={i === 2 || undefined} style={{ top: y }} />)}</div>
    <b className="as-title" style={{ left: mainX, top: 20 }}>My Day</b>
    <div className="as-focus" style={at(focus.x, focus.y, focus.w, focus.h)}><svg viewBox="-80 -80 160 160" aria-hidden="true"><path d={RING} /></svg><small>Today’s focus</small><b>You write this one each morning.</b></div>
    <div className="as-launcher" style={at(rightX + rightW - 300, height - 76, 328, 64)}><span /><i /><i /></div></>;
}
