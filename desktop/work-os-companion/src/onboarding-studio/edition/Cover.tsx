import { useMemo } from "react";
import { fitText, guilloche, range, rays } from "../../welcome/art";
import { minutes, shiftLength, type Form } from "../journey";

/** The four inks, in the order the pages approve them. */
export type Ink = "ink" | "lime" | "orange" | "cobalt";

/** Knocked out of the lime plate; one texture per kind of work. */
function texture(id: string, w: number, h: number) {
  const u = w / 12, rows = Math.ceil(h / u) + 1;
  const cells = range(rows).flatMap((y) => range(13).map((x) => [x, y] as const));
  switch (id) {
    case "engineering": return cells.filter(([x, y]) => (x * 7 + y * 5) % 4 === 0 || (x + y * 3) % 7 === 0).map(([x, y]) => `M${x * u} ${y * u}h${u * 0.72}v${u * 0.72}h${-u * 0.72}Z`).join("");
    case "people-finance": return range(16).map((x) => `M${x * u * 0.8} 0h${u * (0.12 + (x % 4) * 0.13)}v${h}h${-u * (0.12 + (x % 4) * 0.13)}Z`).join("");
    case "design": return cells.map(([x, y]) => (x + y) % 2 ? `M${x * u} ${y * u}h${u}a${u} ${u} 0 0 1 ${-u} ${u}Z` : `M${(x + 1) * u} ${(y + 1) * u}h${-u}a${u} ${u} 0 0 1 ${u} ${-u}Z`).join("");
    case "marketing": return range(14).filter((i) => i % 2).map((i) => { const a = i * u * 0.85, b = a - u * 0.42; return `M${-a} ${h}A${a} ${a} 0 0 1 ${a} ${h}H${b}A${b} ${b} 0 0 0 ${-b} ${h}Z`; }).join("");
    case "sales": return range(34).map((i) => { const x = i * u * 0.72 - h; return `M${x} ${h}L${x + h} 0h${u * 0.24}L${x + u * 0.24} ${h}Z`; }).join("");
    case "support": return cells.filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => `M${x * u + u * 0.38} ${y * u + u * 0.12}h${u * 0.24}v${u * 0.26}h${u * 0.26}v${u * 0.24}h${-u * 0.26}v${u * 0.26}h${-u * 0.24}v${-u * 0.26}h${-u * 0.26}v${-u * 0.24}h${u * 0.26}Z`).join("");
    case "operations": return range(rows * 2).map((y) => `M${(y % 3) * u * 1.6} ${y * u * 0.5}h${w * 0.62}v${u * 0.17}h${-w * 0.62}Z`).join("");
    case "customer-service": return cells.map(([x, y]) => { const r = u * (0.1 + ((x * 2 + y * 3) % 5) * 0.065); return `M${x * u + u / 2 - r} ${y * u + u / 2}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`; }).join("");
    default: return cells.filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => `M${x * u + u * 0.5} ${y * u + u * 0.15}L${x * u + u * 0.9} ${y * u + u * 0.85}H${x * u + u * 0.1}Z`).join("");
  }
}

const cross = (x: number, y: number, r: number) => `M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}M${x - r * 0.55} ${y}a${r * 0.55} ${r * 0.55} 0 1 0 ${r * 1.1} 0a${r * 0.55} ${r * 0.55} 0 1 0 ${-r * 1.1} 0`;

/** Four overprinted plates. A plate that has not been approved sits out of
 *  register; approving its page brings it home. Every mark is drawn from an
 *  answer, which is what the caption beside the finished cover says. */
export function Cover({ w, h, title, form, set, wide = false, footer }: { w: number; h: number; title: string; form?: Form; set: Ink[]; wide?: boolean; footer?: string }) {
  const lines = useMemo(() => {
    const words = title.trim().split(/\s+/).filter(Boolean);
    if (wide && w > 640) return [title];
    return words.length < 2 ? [title || " "] : words.length === 3 && !wide ? words : [words[0]!, words.slice(1).join(" ")];
  }, [title, w, wide]);
  const pad = w * 0.056;
  const size = Math.min(...lines.map((line) => fitText(line, w - pad * 2, wide ? 460 : w * 0.34, w * 0.05, 800, -0.07)), wide ? h * (lines.length > 1 ? 0.27 : 0.42) : w);
  const base = h - (footer ? h * 0.085 : pad * 0.9);
  const lineHeight = size * 0.86;
  const top = base - lineHeight * (lines.length - 1) - size * 0.75;

  const start = form?.arrangement === "scheduled" ? minutes(form.start) ?? 540 : 540;
  const hours = form?.arrangement === "scheduled" ? (shiftLength(form) ?? 480) / 60 : 8;
  const sun = wide
    ? { x: w * (w > 640 ? 0.74 : 0.7), y: Math.min(top - size * 0.02, h * 0.56), r: Math.min(w * 0.19, h * 0.2) }
    : { x: w * 0.6, y: h * (0.46 - Math.max(0, Math.min(1, (start - 300) / 540)) * 0.2), r: w * (0.13 + Math.max(0, Math.min(1, (hours - 3) / 8)) * 0.1) };
  const field = wide ? { y: Math.max(top + size * 0.36, h * 0.6) } : { y: h * 0.5 };
  const days = form?.days ?? [1, 2, 3, 4, 5];
  const kept = form ? form.items.length : 12;
  const rings = form ? Math.max(1, Math.min(4, form.specialtyIds.length)) : 3;
  const seal = wide ? { x: w * (w > 640 ? 0.93 : 0.12), y: w > 640 ? h * 0.24 : h * 0.55, r: Math.min(w, h) * 0.17 } : { x: w * 0.2, y: h * 0.5, r: w * 0.2 };
  const seals = useMemo(() => range(rings).map((i) => guilloche({ r: seal.r * (0.72 - i * 0.07), wave: seal.r * 0.26, petals: Math.max(5, Math.min(24, kept)), phase: (i * Math.PI) / 2.2 })), [rings, kept, seal.r]);
  const dayRays = useMemo(() => range(7).map((i) => ({ d: rays({ count: 1, inner: sun.r * 1.12, outer: sun.r * 1.42, width: 0.034, turn: Math.PI + (Math.PI / 8) * (i + 1) }), on: days.includes((i + 1) % 7) })), [days, sun.r]);
  const pattern = useMemo(() => texture(form?.archetypeId || "engineering", w, h * 0.16), [form?.archetypeId, w, h]);
  const marks = cross(w - pad * 0.62, pad * 0.62, w * 0.014) + cross(pad * 0.62, h - pad * 0.45, w * 0.014);
  const text = (fill: string) => lines.map((line, i) => <text key={i} x={pad * 0.9} y={base - lineHeight * (lines.length - 1 - i)} fontSize={size} fill={fill}>{line}</text>);

  return <svg className="cover" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
    <g className="plate" data-ink="lime" data-set={set.includes("lime")}>
      <path d={`M0 ${field.y}H${w}V${h}H0Z`} fill="var(--plate-lime)" />
      <path d={pattern} transform={`translate(0 ${field.y - (wide ? 0 : h * 0.16)})`} fill={wide ? "var(--plate-paper)" : "var(--plate-lime)"} opacity={wide ? 0.42 : 1} clipPath="inset(0)" />
      <path d={marks} stroke="var(--plate-lime)" strokeWidth={w * 0.002} fill="none" />
    </g>
    <g className="plate" data-ink="orange" data-set={set.includes("orange")}>
      <circle cx={sun.x} cy={sun.y} r={sun.r} fill="var(--plate-orange)" />
      <g transform={`translate(${sun.x} ${sun.y})`}>{dayRays.map((ray, i) => <path key={i} d={ray.d} fill={ray.on ? "var(--plate-orange)" : "none"} stroke="var(--plate-orange)" strokeWidth={w * 0.0022} />)}</g>
      <g className="ghost">{text("var(--plate-orange)")}</g>
      <path d={marks} stroke="var(--plate-orange)" strokeWidth={w * 0.002} fill="none" />
    </g>
    <g className="plate" data-ink="cobalt" data-set={set.includes("cobalt")}>
      <g transform={`translate(${seal.x} ${seal.y})`} fill="none" stroke="var(--plate-cobalt)" strokeWidth={Math.max(1, w * 0.0026)}>{seals.map((d, i) => <path key={i} d={d} />)}</g>
      <g className="ghost">{text("var(--plate-cobalt)")}</g>
      <path d={marks} stroke="var(--plate-cobalt)" strokeWidth={w * 0.002} fill="none" />
    </g>
    <g className="plate" data-ink="ink" data-set={set.includes("ink")}>
      {text("var(--plate-ink)")}
      {footer && <text className="cover-foot" x={pad} y={h - h * 0.035} fontSize={w * 0.031} fill="var(--plate-ink)">{footer}</text>}
      <path d={marks} stroke="var(--plate-ink)" strokeWidth={w * 0.002} fill="none" />
    </g>
  </svg>;
}

/** Where Otto stands on the type in the wide cover: on top of "one". */
export function standingPoint(w: number, h: number) {
  const pad = w * 0.056, single = w > 640;
  const size = Math.min(fitText(single ? "Day one" : "Day", w - pad * 2, 460, w * 0.05, 800, -0.07), h * (single ? 0.42 : 0.27));
  const base = h - pad * 0.9;
  return { x: single ? w * 0.74 : w * 0.74, y: single ? base - size * 0.545 : base - size * 0.86 - size * 0.545, size };
}
