import { memo, useMemo, type CSSProperties, type ReactNode } from "react";
import { fitText, range, seeded, water } from "../../welcome/art";

/** Flat print shapes for the harbour. Everything is drawn here; no images. */

const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const grid = (x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number) => range(cols * rows).map((i) => box(x + (i % cols) * gx, y + Math.floor(i / cols) * gy, w, h)).join("");
const arch = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}Z`;

/** One silhouette per kind of work: `body` is the wall, `lit` its windows, `trim`
 *  the detail that makes it recognizable, `door` where Otto waits. */
interface Building { h: number; body: string; lit: string; trim: string; door: number; planned?: boolean }
export const BUILDINGS: Record<string, Building> = {
  engineering: { h: 330, door: 60, body: `M6 330V128l26-24v24l26-24v24l26-24v226Z${box(70, 34, 14, 90)}${box(24, 84, 4, 40)}`, lit: grid(16, 150, 3, 4, 16, 18, 25, 32) + box(67, 22, 20, 7), trim: `${box(12, 80, 28, 4)}${box(18, 70, 16, 4)}` },
  "people-finance": { h: 262, door: 50, body: `M4 262V112h92v150ZM0 112 50 74l50 38Z`, lit: `${range(4).map((i) => box(14 + i * 21, 128, 9, 92)).join("")}M50 86a9 9 0 1 0 .1 0Z`, trim: box(0, 108, 100, 7) + box(0, 226, 100, 6) },
  design: { h: 300, door: 30, body: `M10 300V120a40 40 0 0 1 80 0V300Z`, lit: `${range(8).map((i) => { const x = 22 + (i % 2) * 28, y = 116 + Math.floor(i / 2) * 32; return i % 3 ? `M${x} ${y}h26a26 26 0 0 1 -26 26Z` : `M${x + 26} ${y + 26}h-26a26 26 0 0 1 26 -26Z`; }).join("")}`, trim: `M50 48a16 16 0 1 0 .1 0Zm0 9a7 7 0 1 1 -.1 0Z` },
  marketing: { h: 372, door: 50, body: `${box(18, 120, 64, 252)}${box(24, 86, 4, 40)}${box(72, 86, 4, 40)}`, lit: `${box(8, 34, 84, 50)}${grid(28, 142, 2, 5, 18, 20, 26, 34)}`, trim: `M20 52v14h10l22 11V41L30 52ZM60 50q9 9 0 18M68 44q15 15 0 30` },
  sales: { h: 292, door: 72, body: `${box(10, 140, 80, 152)}${box(30, 98, 40, 44)}${box(44, 58, 12, 42)}`, lit: `${grid(20, 156, 4, 2, 11, 18, 17, 28)}${box(38, 110, 24, 18)}${box(16, 246, 34, 30)}`, trim: `M4 218h92l-8 24H12Z` },
  support: { h: 316, door: 50, body: `M8 316V112q0-20 20-20h44q20 0 20 20V316Z`, lit: `M50 112a32 32 0 1 0 .1 0Zm0 14a18 18 0 1 1 -.1 0Z${grid(20, 196, 3, 2, 14, 20, 23, 32)}`, trim: `${box(47, 60, 6, 34)}M53 60l24 8-24 9Z` },
  operations: { h: 242, door: 50, body: `M0 242V132l50-26 50 26V242Z${box(82, 40, 6, 100)}${box(18, 40, 82, 6)}`, lit: `${box(22, 168, 56, 74)}${box(38, 134, 24, 12)}`, trim: `${range(5).map((i) => box(22, 178 + i * 13, 56, 3)).join("")}${box(28, 46, 2, 26)}${box(20, 72, 18, 14)}` },
  "customer-service": { h: 282, door: 50, body: `M8 282V140q0-46 42-46t42 46V282Z`, lit: `${arch(18, 128, 18, 44)}${arch(41, 118, 18, 54)}${arch(64, 128, 18, 44)}${grid(20, 192, 3, 1, 14, 24, 23, 30)}`, trim: `M50 58c13 0 15 11 16 26H34c1-15 3-26 16-26Zm-4 28h8v6h-8Z` },
  custom: { h: 268, door: 50, planned: true, body: `M10 268V120L50 84l40 36V268`, lit: `${box(24, 142, 20, 24)}${box(56, 142, 20, 24)}${box(24, 186, 20, 24)}${box(56, 186, 20, 24)}`, trim: `M2 268V104M2 146H98M98 268V104M2 206H98` },
};

export const Front = memo(function Front({ id }: { id: string }) {
  const b = BUILDINGS[id] ?? BUILDINGS.custom!;
  return <svg className="ar-front" data-planned={b.planned || undefined} viewBox="0 0 100 372" style={{ overflow: "visible" }} aria-hidden="true"><g transform={`translate(0 ${372 - b.h})`}>
    <path className="ar-wall" d={b.body} />
    <path className="ar-window" d={b.lit} />
    <path className="ar-trim" d={b.trim} />
    <path className="ar-door" d={arch(b.door - 8, b.h - 34, 16, 34)} />
  </g></svg>;
});

/** The town behind the street, unlit and far enough back to stay quiet. */
export const Skyline = memo(function Skyline({ width, height, seed = 11, className }: { width: number; height: number; seed?: number; className?: string }) {
  const d = useMemo(() => {
    const random = seeded(seed);
    let path = `M0 ${height}`, x = 0;
    while (x < width) {
      const w = 34 + random() * 62, h = height * (0.25 + random() * 0.6), kind = random();
      path += kind > 0.72 ? `L${x} ${height - h}l${w / 2} ${-w * 0.4}l${w / 2} ${w * 0.4}` : kind > 0.6 ? `L${x} ${height - h}a${w / 2} ${w / 2} 0 0 1 ${w} 0` : `L${x} ${height - h}h${w}`;
      x += w;
      path += `V${height}`;
    }
    return `${path}Z`.replace(/(\d+\.\d{2})\d+/g, "$1");
  }, [width, height, seed]);
  return <svg className={className} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><path d={d} /></svg>;
});

export const Water = memo(function Water({ width, height, seed = 5, rows = 13 }: { width: number; height: number; seed?: number; rows?: number }) {
  const d = useMemo(() => water(width, 6, height, seed, rows), [width, height, seed, rows]);
  return <svg className="ar-water" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><path d={d} /></svg>;
});

export const Stars = memo(function Stars({ width, height }: { width: number; height: number }) {
  const d = useMemo(() => { const random = seeded(29); return range(90).map(() => { const s = 1.6 + random() * 3.2, x = random() * width, y = random() * height; return x < Math.max(620, width * 0.5) && y > 40 ? "" : `M${x.toFixed(1)} ${(y - s).toFixed(1)}l${(s * 0.3).toFixed(2)} ${(s * 0.7).toFixed(2)} ${(s * 0.7).toFixed(2)} ${(s * 0.3).toFixed(2)} ${(-s * 0.7).toFixed(2)} ${(s * 0.3).toFixed(2)} ${(-s * 0.3).toFixed(2)} ${(s * 0.7).toFixed(2)} ${(-s * 0.3).toFixed(2)} ${(-s * 0.7).toFixed(2)} ${(-s * 0.7).toFixed(2)} ${(-s * 0.3).toFixed(2)} ${(s * 0.7).toFixed(2)} ${(-s * 0.3).toFixed(2)}Z`; }).join(""); }, [width, height]);
  return <svg className="ar-stars" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><path d={d} /></svg>;
});

/** The employee's boat. Its name is lettered as they type it. */
export function Boat({ name, children, wet, style }: { name: string; children?: ReactNode; wet?: boolean; style?: CSSProperties }) {
  const size = fitText(name || " ", 288, 58, 14, 800, -0.05);
  return <div className="ar-boat" style={style} data-wet={wet || undefined}>
    <div className="ar-boat-crew">{children}</div>
    <svg viewBox="0 0 440 150" aria-hidden="true">
      <path className="ar-hull" d="M6 22H424C414 76 384 116 324 122H112C54 116 18 78 6 22Z" />
      <path className="ar-gunwale" d="M0 12H432l-6 20H6Z" />
      <path className="ar-keel" d="M58 104H378Q352 121 322 122H112Q82 120 58 104Z" />
      {name ? <text className="ar-boat-name" x="215" y={68 + size * 0.33} fontSize={size} textAnchor="middle">{name}</text> : <path className="ar-boat-blank" d="M86 68H344" />}
    </svg>
  </div>;
}

export function Lighthouse({ children }: { children?: ReactNode }) {
  return <div className="ar-light">
    <svg viewBox="0 0 300 860" aria-hidden="true">
      <path className="ar-rock" d="M-40 860 6 790l40-8 26-34 62-10 88 8 24 30 52 14 44 70Z" />
      <path className="ar-tower" d="M92 760 114 236h72l22 524Z" />
      <path className="ar-tower-band" d="M109.500 344h81l4 98h-89.200ZM101.200 542h97.600l4.200 98H97Z" />
      <path className="ar-tower-door" d={arch(134, 684, 32, 72)} />
      <path className="ar-lamp-room" d="M118 132h64v74h-64Z" />
      <path className="ar-lamp" d="M128 140h44v58h-44Z" />
      <path className="ar-dome" d="M108 134q42-74 84 0ZM147 66h6v34h-6Z" />
      <path className="ar-gallery" d="M58 206h184v14H58Z" />
      <path className="ar-rail" d={`M60 172H112M188 172h52${range(5).map((i) => `M${64 + i * 11} 172v34M${192 + i * 11} 172v34`).join("")}`} />
    </svg>
    {children}
  </div>;
}
