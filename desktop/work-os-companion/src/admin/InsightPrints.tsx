import { useId, useState, useRef, useLayoutEffect } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Check,
  Clock3,
  MessagesSquare,
  Files,
  Users,
  Target,
} from "lucide-react";
import { Portrait, papers } from "./PaperAdminArt";
import { formatMinutes as time } from "./data";
import { matrixBuckets } from "./InsightsControlRoom";
import { sum, ratio, type InsightSample, type SamplePerson } from "./insightSamples";
import type { OpenRecord, Bucket } from "./InsightMatrix";
import { formatWorkOsFullDate as date } from "../dateFormat";
const short = (day: string) =>
  new Date(day).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const period = (from: string, to: string) => (from === to ? date(from) : date(from) + " – " + date(to));
import "./insight-prints.css";

const editions = ["Signal", "Mosaic", "Prism"] as const;
type Edition = (typeof editions)[number];
export function initialPrint() {
  if (typeof window === "undefined") return;
  const id = new URLSearchParams(location.search).get("edition");
  return editions.find((s) => s.toLowerCase() === id);
}
export function EditionSwitch({ edition, change }: { edition: Edition; change: (v: Edition) => void }) {
  const [dark, setDark] = useState(() => new URLSearchParams(location.search).get("theme") === "dark");
  function update(next: Edition, night: boolean) {
    const url = new URL(location.href);
    url.searchParams.set("edition", next.toLowerCase());
    url.searchParams.set("theme", night ? "dark" : "light");
    history.replaceState(history.state, "", url);
    document.documentElement.dataset.theme = night ? "dark" : "light";
    setDark(night);
    change(next);
  }
  return (
    <div className="in-editions">
      <div role="group" aria-label="Insights prototypes">
        {editions.map((item) => (
          <button key={item} aria-pressed={item === edition} onClick={() => update(item, dark)}>
            {item}
          </button>
        ))}
      </div>
      <button aria-label="Dark theme" aria-pressed={dark} onClick={() => update(edition, !dark)}>
        {dark ? <Sun size={17} /> : <Moon size={17} />}
      </button>
    </div>
  );
}

export function InkFace({ person }: { person: SamplePerson }) {
  const index = Number(person.id.split("-")[1]) - 1;
  return (
    <span className="in-face" style={{ background: papers[index] }}>
      <Portrait index={index} />
    </span>
  );
}

function Dish() {
  const id = useId();
  return (
    <svg className="in-dish" viewBox="0 0 260 160" aria-hidden="true">
      <defs>
        <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V4" stroke="#191b15" strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse fill={`url(#${id})`} cx="116" cy="142" rx="100" ry="11" />
      <g stroke="#191b15" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M79 139L111 64H126L150 139H140L116 87L91 139Z" fill="#fffef6" />
        <path d="M95 111H133M87 130L129 103M96 104L142 130M112 99L118 113" fill="none" />
        <path d="M66 35Q50 124 164 104Z" fill="#3651ed" />
        <g transform="rotate(35 115 69)">
          <ellipse cx="115" cy="69" rx="64" ry="17" fill="#fffef7" />
          <ellipse cx="115" cy="69" rx="58" ry="12" fill={`url(#${id})`} strokeWidth="1.4" />
          <path d="M68 67L115 19L161 67M115 19V72" fill="none" />
          <rect x="106" y="11" width="18" height="20" rx="5" fill="#ff7847" />
        </g>
        <path
          d="M151 18Q164 21 168 34M154 8Q177 13 180 33M188 124H212M200 112V136M192 116L208 132M208 116L192 132M30 67H49M39 58V76"
          fill="none"
        />
        <circle cx="221" cy="54" r="15" fill="#ff7645" />
        <ellipse cx="221" cy="54" rx="29" ry="5.5" transform="rotate(-25 221 54)" fill="none" />
        <circle cx="55" cy="107" r="4" fill="#191b15" />
        <circle cx="190" cy="83" r="2" />
        <circle cx="22" cy="38" r="2" />
        <path d="M73 139H157" strokeWidth="5" />
      </g>
    </svg>
  );
}

const metrics = [
  ["Tasks completed", "outcomesCompleted", Check],
  ["Session time", "observedMinutes", Clock3],
  ["Check-ins", "updates", MessagesSquare],
  ["Reports", "eodSubmitted", Files],
] as const;
type Scope = { data: InsightSample; open: OpenRecord };
const label = (b: Bucket) =>
  b.kind === "day"
    ? new Date(b.start).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })
    : short(b.start);
function facts(person: SamplePerson, b: Bucket) {
  return sum(person.days.filter((d) => b.days.includes(d.date)));
}

export function Signal({ data, open, prism }: { prism: boolean } & Scope) {
  const [selection, choose] = useState({ range: data.range, key: "" });
  const selected = selection.range === data.range ? selection.key : "";
  const setSelected = (key: string) => choose({ range: data.range, key });
  const [metric, setMetric] = useState(0);
  const [highlight, setHighlight] = useState("");
  const [member, setMember] = useState("");
  const person = data.people.find((p) => p.id === member) ?? data.people[0];
  const people = prism ? [person] : data.people;
  const buckets = matrixBuckets(data.series, data.range);
  const [title, key] = metrics[metric];
  const fmt = (n: number) => (key === "observedMinutes" ? time(n) : String(n));
  const totals = prism ? person.totals : data.totals;
  const series = buckets.map((bucket) => {
    const parts = people.map((p) => facts(p, bucket));
    return { bucket, parts, value: sum(parts)[key] };
  });
  const peak = Math.max(1, ...series.map((s) => s.value));
  const current = series.find((s) => s.bucket.key === selected) ?? series[series.length - 1];
  const pos = series.indexOf(current);
  const { bucket, parts } = current;
  const move = (step: number) => setSelected(series[pos + step].bucket.key);
  const delta = data.previous ? totals[key] - data.previous[key] : null;
  const rangeLabel = period(bucket.start, bucket.end);
  const points = series.map((s, i) => [((i + 0.5) * 1000) / series.length, 100 - (s.value / peak) * 95]);
  const line = points.map((p) => p.join(",")).join(" ");
  const track = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(track.current!);
    return () => observer.disconnect();
  }, []);
  const minimum = metric === 1 ? (data.range === "7d" ? 60 : 86) : data.range === "7d" ? 50 : 68;
  const capacity = Math.max(1, Math.floor(width / minimum));
  const step = width / capacity;
  useLayoutEffect(() => {
    const rail = track.current!;
    const start = Math.round(rail.scrollLeft / step) || 0;
    if (pos < start || pos >= start + capacity || Math.abs(rail.scrollLeft - start * step) > 1)
      rail.scrollLeft = Math.max(0, pos - capacity + 1) * step;
  }, [step, capacity, pos]);
  const pattern = useId();
  return (
    <>
      {prism && (
        <div className="in-roll" role="group" aria-label="Select an employee">
          {data.people.map((p) => (
            <button key={p.id} aria-pressed={p === person} onClick={() => setMember(p.id)}>
              <InkFace person={p} />
              {p.name.split(" ")[0]}
              <span className="sr-only"> {p.name.split(" ").slice(1).join(" ")}</span>
            </button>
          ))}
        </div>
      )}
      <div className="in-spread">
        {prism && <Passport person={person} open={open} />}
        <div className="in-chart">
          <div className="in-metrics" role="group" aria-label="Chart metric">
            {metrics.map(([label, , Icon], i) => (
              <button key={label} aria-pressed={metric === i} onClick={() => setMetric(i)}>
                <Icon size={16} />
                {i === 0 ? "Tasks" : label}
              </button>
            ))}
          </div>
          <div className="in-number" aria-live="polite">
            <strong data-long={metric === 1 || undefined}>{fmt(totals[key])}</strong>
            <b>{key === "eodSubmitted" ? "Reports submitted" : title}</b>
            {!prism && (
              <>
                <small>
                  {delta === null
                    ? "No previous data"
                    : delta === 0
                      ? "Same as previous period"
                      : fmt(Math.abs(delta)) +
                        (delta > 0 ? " more" : metric === 1 ? " less" : " fewer") +
                        " than the previous " +
                        parseInt(data.range) +
                        " days"}
                </small>
                <Dish />
              </>
            )}
          </div>
          <div className="in-plot-scroll" ref={track}>
            <div className="in-plot" role="group" aria-label={title} style={{ minWidth: series.length * step }}>
              {prism && (
                <svg preserveAspectRatio="none" viewBox="0 0 1000 100" aria-hidden="true">
                  <defs>
                    <pattern id={pattern} width="8" height="3" patternUnits="userSpaceOnUse">
                      <circle cx="3" cy="1" r=".83" fill="#191b15" />
                    </pattern>
                  </defs>
                  <polygon
                    points={points[0][0] + ",100 " + line + " " + points[points.length - 1][0] + ",100"}
                    fill="#ff8757"
                  />
                  <polygon
                    points={points[0][0] + ",100 " + line + " " + points[points.length - 1][0] + ",100"}
                    fill={`url(#${pattern})`}
                  />
                  <polyline
                    points={line}
                    stroke="currentColor"
                    vectorEffect="non-scaling-stroke"
                    strokeWidth="2.5"
                    fill="none"
                  />
                </svg>
              )}
              {series.map((s, i) => (
                <button
                  key={s.bucket.key}
                  aria-label={period(s.bucket.start, s.bucket.end) + ", " + fmt(s.value) + " " + title}
                  aria-pressed={current === s}
                  onClick={() => setSelected(s.bucket.key)}
                >
                  <span className="in-stack">
                    {prism ? (
                      <i style={{ bottom: 100 - points[i][1] + "%" }}>
                        <b>{fmt(s.value)}</b>
                      </i>
                    ) : (
                      <span style={{ height: (s.value / peak) * 100 + "%" }}>
                        <b>{fmt(s.value)}</b>
                        {s.parts.map(
                          (part, j) =>
                            part[key] > 0 && (
                              <i
                                key={j}
                                data-dim={highlight ? highlight !== people[j].id : undefined}
                                style={{ flex: part[key], background: colors[Number(people[j].id.slice(2)) - 1] }}
                              />
                            ),
                        )}
                      </span>
                    )}
                  </span>
                  <span>{label(s.bucket)}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="in-walk">
            <div aria-live="polite">
              <b>{rangeLabel}</b>
              <small>
                {fmt(current.value)}{" "}
                {metric === 1 ? "in sessions" : metric === 3 ? "reports submitted" : title.toLowerCase()}
                {bucket.kind === "week" ? " · Week" : " "}
              </small>
            </div>
            <button aria-label="Previous interval" disabled={!pos} onClick={() => move(-1)}>
              <ChevronLeft size={16} />
            </button>
            <button aria-label="Next interval" disabled={pos === series.length - 1} onClick={() => move(1)}>
              <ChevronRight size={16} />
            </button>
            {prism && (
              <button className="in-cta" onClick={() => open(person, bucket)}>
                View {bucket.kind}
                <ArrowUpRight size={16} />
              </button>
            )}
          </div>
        </div>
        {!prism && (
          <aside className="in-list">
            <h2>{bucket.kind === "day" ? short(bucket.start) : "Week of " + short(bucket.start)}</h2>
            <p>{title} by person</p>
            {people.map((p, i) => (
              <button
                key={p.id}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHighlight(p.id);
                }}
                onPointerLeave={() => setHighlight("")}
                onFocus={() => setHighlight(p.id)}
                onBlur={() => setHighlight("")}
                onClick={() => open(p, bucket)}
                aria-label={p.name + ", " + rangeLabel + ", " + fmt(parts[i][key]) + " " + title}
              >
                <i style={{ background: colors[Number(p.id.slice(2)) - 1] }} />
                <InkFace person={p} />
                <span>{p.name}</span>
                <b>{fmt(parts[i][key])}</b>
                <ArrowUpRight size={14} />
              </button>
            ))}
          </aside>
        )}
      </div>
      {!prism && <Stats data={data} />}
    </>
  );
}
const colors = ["#334be0", "#ff7744", "#fffdf5", "#ab9df8", "#ffbece", "#73cedd", "#ffce48", "#96da91"];
function Passport({ person: p, open }: { person: SamplePerson; open: OpenRecord }) {
  const t = p.totals;
  return (
    <aside className="in-pass">
      <div className="in-cover">
        <InkFace person={p} />
        <svg viewBox="0 0 240 240" aria-hidden="true">
          {Array.from({ length: 45 }, (_, i) => (
            <ellipse
              key={i}
              cx="120"
              cy="120"
              rx="118"
              ry="80"
              transform={`rotate(${4 * i} 120 120)`}
              fill="none"
              stroke="#1b1c16"
              strokeWidth=".85"
            />
          ))}
        </svg>
      </div>
      <h2>{p.name}</h2>
      <p>{p.role}</p>
      <div className="in-plan">
        <span>Plan completed</span>
        <b>{ratio(t.plannedCompleted, t.planned)}</b>
        <i>
          <em style={{ width: (t.planned ? (100 * t.plannedCompleted) / t.planned : 0) + "%" }} />
        </i>
        <small>
          {t.plannedCompleted} of {t.planned} planned items
        </small>
      </div>
      <button className="in-cta" onClick={() => open(p)}>
        Full record <ArrowUpRight size={16} />
      </button>
    </aside>
  );
}
export function Stats({ data }: { data: InsightSample }) {
  const t = data.totals;
  return (
    <div className="in-stats">
      <Blocks />
      {(
        [
          [Check, "Tasks completed", t.outcomesCompleted, t.outcomesLate + " late"],
          [
            Target,
            "Plan completed",
            ratio(t.plannedCompleted, t.planned),
            t.plannedCompleted + " of " + t.planned + " planned",
          ],
          [
            Users,
            "Active employees",
            data.active + " / " + data.people.length,
            time(t.observedMinutes) + " in sessions",
          ],
          [
            Files,
            "Reports submitted",
            t.eodSubmitted,
            t.eodApproved + " approved · " + t.eodRejected + " returned",
          ],
        ] as const
      ).map(([Icon, name, n, note]) => (
        <div key={name}>
          <b>
            <Icon size={16} />
            {name}
          </b>
          <strong>{n}</strong>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}

function Blocks() {
  const id = useId();
  return (
    <svg className="in-blocks" viewBox="0 -14 170 170" aria-hidden="true">
      <defs>
        <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <path d="M0 0V4" stroke="#191b15" strokeWidth="2" />
        </pattern>
      </defs>
      <g stroke="#191b15" strokeWidth="2.3" strokeLinejoin="round">
        {(
          [
            [84, 75, "#ffe893"],
            [49, 94, "#ff8050"],
            [119, 94, "#b5a5ff"],
            [84, 113, "#fffefa"],
            [84, 39, "#d5fc6c"],
          ] as const
        ).map(([x, y, c]) => (
          <g key={x + "-" + y} transform={`translate(${x} ${y - 27})`}>
            <path d="M-35 0L0-19L35 0V35L0 54L-35 35Z" fill={c} />
            <path d="M0 19L35 0V35L0 54Z" fill={`url(#${id})`} />
            <path d="M-35 0L0 19L35 0" fill="none" />
          </g>
        ))}
      </g>
      <path d="M20 17V47M5 32H35M10 22L30 42M30 22L10 42M144 9V33M132 21H156" stroke="#fffef7" strokeWidth="2.5" />
    </svg>
  );
}
