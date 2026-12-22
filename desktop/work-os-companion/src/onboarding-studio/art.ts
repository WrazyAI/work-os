/** Procedural print artwork. Pure functions, deterministic, no assets. */
export const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const n = (value: number) => Number(value.toFixed(1));

/** A guilloche ring: one continuous engraved line, the brand's cobalt seal. */
export function guilloche({ r = 100, wave = 26, petals = 12, phase = 0, points = 720 }: { r?: number; wave?: number; petals?: number; phase?: number; points?: number }) {
  return range(points + 1).map((i) => {
    const t = (i / points) * Math.PI * 2;
    const radius = r + Math.sin(t * petals + phase) * wave;
    return `${i ? "L" : "M"}${n(Math.cos(t) * radius)} ${n(Math.sin(t) * radius)}`;
  }).join("") + "Z";
}

/** Wedge rays between two radii. */
export function rays({ count, inner, outer, width = 0.5, turn = 0 }: { count: number; inner: number; outer: number; width?: number; turn?: number }) {
  const step = (Math.PI * 2) / count;
  return range(count).map((i) => {
    const a = i * step + turn, w = (step * width) / 2;
    const at = (radius: number, angle: number) => `${n(Math.cos(angle) * radius)} ${n(Math.sin(angle) * radius)}`;
    return `M${at(inner, a - w)}L${at(outer, a - w)}L${at(outer, a + w)}L${at(inner, a + w)}Z`;
  }).join("");
}

/** Repeatable noise so the engraving never changes between renders. */
export function seeded(seed: number) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646; };
}

/** Engraved water: lens-shaped dashes that widen and thin out toward the viewer. */
export function water(width: number, top: number, bottom: number, seed = 7, rows = 17) {
  const random = seeded(seed);
  let path = "";
  for (let row = 0; row < rows; row += 1) {
    const depth = row / (rows - 1);
    const y = top + (bottom - top) * Math.pow(depth, 1.55) + 5;
    const long = 26 + depth * 150, thick = 1 + depth * 3.2;
    let x = -random() * long;
    while (x < width) {
      const len = long * (0.45 + random() * 0.9);
      path += `M${n(x)} ${n(y)}q${n(len / 2)} ${n(-thick)} ${n(len)} 0q${n(-len / 2)} ${n(thick)} ${n(-len)} 0Z`;
      x += len + long * (0.35 + random() * 1.5);
    }
  }
  return path;
}

/** A ridge line as a closed shape sitting on a base. */
export function ridge(width: number, base: number, points: [number, number][]) {
  let path = `M0 ${base}L${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!;
    path += `C${n(x0 + (x1 - x0) * 0.45)} ${y0} ${n(x1 - (x1 - x0) * 0.45)} ${y1} ${x1} ${y1}`;
  }
  return `${path}L${width} ${base}Z`;
}

let ruler: CanvasRenderingContext2D | null = null;
/** Largest size at which text fits, measured in the brand face. */
export function fitText(text: string, width: number, max: number, min: number, weight = 760, tracking = -0.065) {
  if (typeof document === "undefined") return max;
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return max;
  ruler.font = `${weight} 100px TrailInter, "Segoe UI", sans-serif`;
  const natural = ruler.measureText(text || " ").width + text.length * tracking * 100;
  return Math.max(min, Math.min(max, (width / Math.max(natural, 1)) * 100));
}
