import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from "react";
import { SaveNote } from "../fields";
import "./reveal.css";
import { daysText, listText, minutes, type Form, type Journey } from "../setup";
import type { PartId } from "../assembly2/geometry";
import { formatWorkOsClock } from "../../dateFormat";
import { FOOT } from "./poster";

/** What someone chose under the poster. Both build the board first. */
export type Goal = "" | "day" | "check";
/** Said large as each part lands. The last one is Otto's own corner. */
export const LANDS: Record<PartId, string> = { you: "Your name.", work: "Your work.", week: "Your week.", privacy: "And Otto." };

/** The canvas is what peels, but a browser draws none of it while the loading
 *  screen is in front. A plain copy hangs behind it until it moves. */
export function Poster({ canvas, art, fading, onPointerDown }: { canvas: Ref<HTMLCanvasElement>; art: HTMLImageElement | null; fading: boolean; onPointerDown: (event: PointerEvent<HTMLElement>) => void }) {
  return <>
    <canvas ref={canvas} className="rv-poster" data-fading={fading || undefined} aria-hidden="true" onPointerDown={onPointerDown} />
    {art && <div className="rv-behind" aria-hidden="true" style={{ "--art": `url("${art.src}")`, "--foot": `${(FOOT / Number(art.dataset.width)) * 100}cqw` } as CSSProperties}><i /><i /></div>}
  </>;
}

export function Choice({ j, up, go }: { j: Journey; up: boolean; go: (goal: Goal) => void }) {
  return <main className="a2-start rv-choice" inert={up}>
    <h1 data-step-heading tabIndex={-1}>Same work. <em>New place.</em></h1>
    <p>Work OS has been redesigned. Your tasks, conversations and settings are where you left them.</p>
    <div className="rv-go"><button type="button" className="b-main" disabled={j.entering} onClick={() => go("day")}>{j.entering && <i className="f-busy" aria-hidden="true" />}{j.entering ? "Opening your workspace" : "Show me my day"}</button>
      <button type="button" className="b-quiet" disabled={j.entering} onClick={() => go("check")}>Check my setup first</button></div>
  </main>;
}

const on = (value: boolean) => (value ? "on" : "off");
const time = (value: string) => { const at = minutes(value); return at === null ? value : formatWorkOsClock(at); };
/** One line, and a quieter one under it, for each part. */
export function summary(form: Form, archetype: Journey["archetype"]): Record<PartId, [label: string, value: string, detail: string]> {
  const specialties = form.specialtyIds.map((id) => [...(archetype?.specialties ?? []), ...form.offered].find((entry) => entry.id === id)?.name).filter((name): name is string => Boolean(name));
  return {
    you: ["Name", form.name, ""],
    work: ["Work", form.archetypeId === "custom" ? form.customRole : archetype?.name ?? "Not chosen", specialties.length ? listText(specialties) : `Otto listens for ${form.items.length} ${form.items.length === 1 ? "thing" : "things"}`],
    week: ["Week", `${daysText(form.days)}, ${form.arrangement === "scheduled" ? `${time(form.start)} to ${time(form.end)}` : "flexible hours"}`, `Notifications ${on(form.notifications)}, voice ${on(form.voice)}`],
    privacy: ["Left out", form.exclusions.trim() || "Nothing", "Apps and sites you asked to leave out"],
  };
}
const FIELDS: Record<PartId, (keyof Form)[]> = { you: ["name"], work: ["archetypeId", "customRole", "specialtyIds", "items"], week: ["days", "arrangement", "start", "end", "timezone", "notifications", "voice"], privacy: ["exclusions"] };
const HOURS: (keyof Form)[] = ["days", "arrangement", "start", "end", "timezone"];
const differs = (a: Form, b: Form, keys: (keyof Form)[]) => keys.some((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
export const changed = (before: Form, now: Form) => ({ parts: (Object.keys(FIELDS) as PartId[]).filter((id) => differs(before, now, FIELDS[id])), hours: differs(before, now, HOURS) });

export function Review({ j, before, open }: { j: Journey; before: Form; open: () => void }) {
  const rows = summary(j.form, j.archetype), { parts, hours } = changed(before, j.form);
  // Pressed while a change is still being saved: go once it is. If it can't be
  // saved, stay, so nobody leaves without being told.
  const [wanted, setWanted] = useState(false), leave = useRef(open); leave.current = open;
  useEffect(() => { if (!wanted || j.save === "saving") return; setWanted(false); if (j.save === "saved" || j.save === "offline") leave.current(); }, [j.save, wanted]);
  return <main className="a2-page" data-part="review"><form onSubmit={(event) => { event.preventDefault(); if (j.save === "saving") setWanted(true); else open(); }}>
    <div className="a2-body">
      <h1 data-step-heading tabIndex={-1}>Is this still right?</h1>
      <p className="a2-says">It’s all as you left it. If something’s out of date, change it here or pick it up off the board.</p>
      <ul className="rv-rows">{(Object.keys(rows) as PartId[]).map((id) => { const [label, value, detail] = rows[id]; return <li key={id}><button type="button" disabled={j.entering} onClick={() => j.move(id)}>
        <span>{label}{parts.includes(id) && <em>Changed</em>}</span><b>{value}</b>{detail && <small>{detail}</small>}<i>Change<span className="sr-only"> {label.toLowerCase()}</span></i></button></li>; })}</ul>
      <p className="rv-hours" role="status">{hours && j.save !== "failed" && "An administrator reviews your new hours before anything official changes."}</p>
    </div>
    <footer><SaveNote j={j} /><button type="submit" className="b-main" disabled={j.entering || j.save === "conflict"} aria-busy={wanted || undefined}>{(j.entering || wanted) && <i className="f-busy" aria-hidden="true" />}{j.entering ? "Opening your workspace" : wanted ? "Saving your change" : j.save === "failed" ? "Go without saving" : "Show me my day"}</button></footer>
  </form></main>;
}
