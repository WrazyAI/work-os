import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Search,
  Sun,
  Moon,
  GitPullRequest,
  Video,
  Activity,
  FileCheck2,
  X,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ArrowRight,
  Stamp,
} from "lucide-react";
import SidebarNav from "./SidebarNav";
import { applyAppearance } from "./appearance";
import "./styles/evidence-paper.css";

const providers = [
  { label: "GitHub", kind: "Work", Icon: GitPullRequest },
  { label: "Loom", kind: "Recordings", Icon: Video },
  { label: "Worktivity", kind: "Activity", Icon: Activity },
  { label: "Tasks", kind: "Work", Icon: FileCheck2 },
];
const samples = [
  [
    "16:42",
    0,
    "Client portal revisions",
    "Opened pull request #482 to simplify the client sign-in flow and improve the mobile layout.",
  ],
  [
    "16:08",
    1,
    "Portal walkthrough",
    "Shared a 4 min 12 sec walkthrough of the new sign-in flow and account settings.",
  ],
  [
    "15:36",
    3,
    "Mobile layout review",
    "Marked the mobile review complete and attached the final notes.",
  ],
  [
    "14:30",
    2,
    "Figma and Chrome",
    "Figma and Chrome were active between 13:30 and 14:30.",
  ],
  [
    "13:12",
    0,
    "Account settings update",
    "Pushed two commits to update profile validation and error messages.",
  ],
  [
    "11:45",
    3,
    "Client handoff checklist",
    "Added the launch checklist and marked the handoff task complete.",
  ],
  [
    "10:20",
    2,
    "VS Code and Chrome",
    "VS Code and Chrome were active between 09:20 and 10:20.",
  ],
  [
    "09:14",
    1,
    "Morning design review",
    "Shared a 2 min 45 sec recording of the first portal sketches.",
  ],
] as const;
const yesterday = [
  [
    "17:20",
    3,
    "Prototype handoff",
    "Marked the client prototype ready for review.",
  ],
  [
    "15:10",
    0,
    "Portal navigation",
    "Opened pull request #479 to update the navigation.",
  ],
  [
    "12:15",
    2,
    "Figma and Slack",
    "Figma and Slack were active between 11:15 and 12:15.",
  ],
  [
    "09:30",
    1,
    "Kickoff notes",
    "Shared a 3 min 10 sec recording of the project brief.",
  ],
] as const;
type Item = (typeof samples)[number] | (typeof yesterday)[number];
const concepts = ["Postmark", "Reel", "Cabinet"];
const filters = ["All", "Work", "Recordings", "Activity"];
const dates = ["Monday, Sep 14", "Friday, Sep 11", "Thursday, Sep 10"];
const query = new URLSearchParams(location.search);
function Icon({ item }: { item: Item }) {
  const { Icon } = providers[item[1]];
  return (
    <span className={"ev-icon ev-c" + item[1]}>
      <Icon size={19} aria-hidden />
    </span>
  );
}
// Source-specific ink illustrations printed on the sample records.
function Print({ item }: { item: Item }) {
  const n = item[1];
  const tilt = parseInt(item[0], 10) < 14 ? -1 : 1;
  return (
    <svg
      className={"ev-print ev-c" + n}
      viewBox="0 0 400 160"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <g
        transform={
          tilt === 1 || n === 1 || n === 3
            ? undefined
            : "translate(400 0) scale(-1 1)"
        }
        fill="none"
        stroke="currentColor"
      >
        {n === 1 ? (
          <>
            {Array.from({ length: 34 }, (_, i) => (
              <ellipse
                key={i}
                cx={200}
                cy={80}
                rx={175 - i * 3.6}
                ry={96 - i * 2.4}
                transform={`rotate(${(i * 3 - 22) * tilt} 200 80)`}
                strokeWidth="1.6"
              />
            ))}
            <circle cx="200" cy="80" r="34" fill="currentColor" />
            <path d="M192 65L215 80 192 95Z" fill="#d1cbff" />
          </>
        ) : n === 2 ? (
          <>
            {Array.from({ length: 36 }, (_, i) => (
              <path
                key={i}
                d={`M-10 ${24 + i * 3} Q75 ${130 - i} 140 ${66 + i * 3} T250 ${39 + i * 3} T410 ${65 + i * 2}`}
                strokeWidth="1.5"
              />
            ))}
            <circle cx="220" cy="74" r="36" fill="#bfe2fa" strokeWidth="2" />
            <path d="M194 75h13l6-13 8 26 7-20 4 7h14" strokeWidth="3" />
          </>
        ) : n === 3 ? (
          <>
            {" "}
            {Array.from({ length: 30 }, (_, i) => (
              <rect
                key={i}
                x={43 + 5 * i}
                y={-77 + 5 * i}
                width={314 - 10 * i}
                height={314 - 10 * i}
                strokeWidth="1.6"
                transform={`rotate(${i * 2.8 * tilt} 200 80)`}
              />
            ))}
            <circle cx="200" cy="80" r="33" fill="#ffc69c" strokeWidth="2" />
            <path d="M182 80l13 12 23-26" strokeWidth="5" />
          </>
        ) : (
          <>
            <circle cx={263} cy={68} r={43} fill="currentColor" />
            {Array.from({ length: 38 }, (_, i) => {
              const y = 99 + i * 2.55;
              const x = 110 + Math.sin(i / 12 + n) * 45;
              return (
                <path
                  key={i}
                  d={`M-5 ${y - 12} C${x} ${y - 130 + i * 1.6} 160 ${y + 65} 270 ${y + 5} S398 ${y - 20 + i} 420 ${y - 70}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.45}
                />
              );
            })}
            {Array.from({ length: 14 }, (_, i) => (
              <path
                key={i}
                d={`M0 ${155 + i * 3} Q118 ${57 + i * 3} 225 ${135 + i * 3} T410 ${131 + i * 3}`}
                stroke="currentColor"
                strokeWidth="1.2"
                fill="none"
              />
            ))}
            <path
              d="M175 37q6 0 10 5q1-7 9-9m5-10q4 1 6 4q1-5 6-6m-53 3q4 0 6 4q1-5 6-6"
              stroke="currentColor"
              strokeWidth="1.7"
              fill="none"
            />
          </>
        )}
      </g>
    </svg>
  );
}
export default function EvidencePaper() {
  const [style, setStyle] = useState(
    Math.max(
      0,
      concepts.findIndex((x) => x.toLowerCase() === query.get("paper")),
    ),
  );
  const [dark, setDark] = useState(query.get("theme") === "dark");
  const [day, setDay] = useState(query.get("state") === "empty" ? 2 : 0);
  const [state, setState] = useState(query.get("state"));
  const [filter, setFilter] = useState("All");
  const [text, setText] = useState("");
  const [oldest, setOldest] = useState(false);
  const [picked, pick] = useState<Item | null>(null);
  const [notice, setNotice] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    applyAppearance(
      {
        theme: dark ? "dark" : "light",
        textSize: "medium",
        mascotSize: "large",
      },
      document.documentElement,
      dark,
    );
  }, [dark]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(id);
  }, [notice]);
  const all: readonly Item[] = day === 0 ? samples : day === 1 ? yesterday : [];
  const filtered = all.filter((i) =>
    [i[0], i[2], i[3], providers[i[1]].label]
      .join(" ")
      .toLowerCase()
      .includes(text.trim().toLowerCase()),
  );
  const match = (i: Item, f: string) =>
    f === "All" || providers[i[1]].kind === f;
  const list = filtered.filter((i) => match(i, filter));
  if (oldest) list.reverse();
  const active = picked && list.includes(picked) ? picked : list[0];
  const index = list.indexOf(active);
  const frame = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = frame.current;
    if (el && el.parentElement) {
      const rail = el.parentElement;
      rail.scrollLeft +=
        el.getBoundingClientRect().left -
        rail.getBoundingClientRect().left -
        (rail.clientWidth - el.offsetWidth) / 2;
    }
  }, [active, style, index, list.length]);
  function move(delta: number) {
    pick(list[(index + delta + list.length) % list.length]);
  }
  function reset() {
    setText("");
    setFilter("All");
    pick(null);
  }
  function changeDay(value: number) {
    reset();
    setDay(value);
    setState(null);
  }
  function show(item: Item) {
    pick(item);
    ref.current?.showModal();
  }
  const arrows = list.length > 1 && (
    <div className="ev-flex">
      <button aria-label="Previous record" onClick={() => move(-1)}>
        <ChevronLeft />
      </button>
      <button aria-label="Next record" onClick={() => move(1)}>
        <ChevronRight />
      </button>
    </div>
  );
  const broken = state === "loading" || state === "error";
  const foot = (i: Item) =>
    i[1] === 2
      ? "App use gives context. It doesn’t confirm task completion."
      : i[1] === 1
        ? "Recording shared by you. Playback is unavailable in this sample."
        : i[1] === 0
          ? "Recorded by GitHub"
          : "Reported by you in Tasks";
  function meta(i: Item) {
    return (
      <span className="ev-meta">
        {providers[i[1]].label} ·{" "}
        {i[1] === 2
          ? "Activity context"
          : i[1] === 1
            ? "Recording"
            : "Work record"}
      </span>
    );
  }
  const art = active && (
    <div className="ev-art">
      <Print item={active} />
      {style === 0 && (
        <>
          <div className="ev-post" aria-hidden>
            WRAZY HQ<strong>{dates[day].slice(-6)}</strong>2026
          </div>
          <span>
            № {String(all.length - all.indexOf(active)).padStart(3, "0")}
          </span>
        </>
      )}
    </div>
  );
  const record = active && (
    <>
      <div className="ev-flex">
        <Icon item={active} />
        {meta(active)}
        <b className="ev-end">{active[0]}</b>
      </div>
      <h2>{active[2]}</h2>
      <p>{active[3]}</p>
    </>
  );
  const rows = list.map((i) => (
    <button
      key={i[0]}
      className="ev-row"
      aria-pressed={style === 2 ? undefined : active === i}
      onClick={() =>
        style === 0 && window.matchMedia("(min-width: 961px)").matches
          ? pick(i)
          : show(i)
      }
    >
      {style === 2 && <Print item={i} />}
      <Icon item={i} />
      <span>
        <strong>{i[2]}</strong>
        {meta(i)}
      </span>
      <time>{i[0]}</time>
      <ArrowUpRight size={16} />
    </button>
  ));
  return (
    <div className="workspace preview-workspace">
      <SidebarNav
        initiallyCollapsed
        activeView="evidence"
        onNavigate={(v) => {
          if (v !== "evidence") setNotice("This preview covers Evidence only.");
        }}
        onNewChat={() => setNotice("Chat is outside this preview.")}
      />
      <div className="stage ev-stage" data-theme={dark ? "dark" : undefined}>
        <main className={"ev ev-" + style}>
          <header className="ev-flex">
            <h1>Evidence</h1>
            <div className="ev-switch ev-flex">
              {concepts.map((c, j) => (
                <button
                  key={c}
                  aria-pressed={j === style}
                  onClick={() => {
                    setStyle(j);
                    const u = new URL(location.href);
                    u.searchParams.set("paper", c.toLowerCase());
                    history.replaceState(null, "", u);
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
            <button aria-label="Toggle theme" onClick={() => setDark(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
          </header>
          <div className="ev-controls ev-flex">
            <div className="ev-flex">
              <button
                disabled={day === 2}
                aria-label="Previous workday"
                onClick={() => changeDay(day + 1)}
              >
                <ChevronLeft />
              </button>
              <b>{dates[day]}</b>
              <button
                disabled={!day}
                aria-label="Next workday"
                onClick={() => changeDay(day - 1)}
              >
                <ChevronRight />
              </button>
            </div>
            <label className="ev-flex">
              <Search />
              <input
                aria-label="Search evidence"
                type="search"
                value={text}
                placeholder="Search evidence"
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <button
              title={oldest ? "Oldest first" : "Newest first"}
              aria-label={oldest ? "Oldest first" : "Newest first"}
              onClick={() => setOldest(!oldest)}
            >
              {oldest ? <ArrowUpNarrowWide /> : <ArrowDownWideNarrow />}
            </button>
          </div>
          <div className="ev-body">
            <div className="ev-list">
              {!broken && (
                <div className="ev-filters ev-flex">
                  {filters.map((f) => (
                    <button
                      key={f}
                      aria-pressed={filter === f}
                      onClick={() => setFilter(f)}
                    >
                      {f}{" "}
                      <span>{filtered.filter((i) => match(i, f)).length}</span>
                    </button>
                  ))}
                </div>
              )}
              {broken || !active ? (
                <section className="ev-blank" role="status">
                  <Stamp size={35} />
                  <h2>
                    {broken
                      ? state === "loading"
                        ? "Loading evidence…"
                        : "Couldn’t load evidence"
                      : all.length
                        ? "No matching records"
                        : "No evidence for this day"}
                  </h2>
                  <button
                    onClick={() =>
                      broken
                        ? setState(null)
                        : all.length
                          ? reset()
                          : changeDay(1)
                    }
                  >
                    {broken
                      ? state === "loading"
                        ? "Finish sample load"
                        : "Retry"
                      : all.length
                        ? "Clear filters"
                        : "View Friday"}
                  </button>
                </section>
              ) : (
                <>
                  {style === 1 && (
                    <section className="ev-reel">
                      <div className="ev-flex">
                        <b>Day reel</b>
                        <span>
                          {index + 1} / {list.length}
                        </span>
                        {arrows}
                      </div>
                      <div className="ev-frames">
                        {list.map((i) => (
                          <button
                            key={i[0]}
                            ref={active === i ? frame : undefined}
                            aria-label={i[0] + " " + i[2]}
                            aria-pressed={active === i}
                            onClick={() => pick(i)}
                          >
                            <Print item={i} />
                            <time>{i[0]}</time>
                          </button>
                        ))}
                      </div>
                      <div className="ev-feature">
                        <Icon item={active} />
                        <div>
                          {meta(active)}
                          <h2>{active[2]}</h2>
                          <p>{active[3]}</p>
                        </div>
                        <button onClick={() => show(active)}>
                          Details <ArrowUpRight />
                        </button>
                      </div>
                    </section>
                  )}
                  <div className="ev-rows">{rows}</div>
                </>
              )}
            </div>
            {!broken && active && style === 0 && (
              <aside className="ev-slip">
                <div key={active[0]} className="ev-ticket">
                  {art}
                  <div className="ev-copy">
                    {record}
                    <button onClick={() => show(active)}>
                      View record <ArrowUpRight />
                    </button>
                  </div>
                  <div className="ev-tear">
                    <span aria-hidden />
                    <small>{foot(active)}</small>
                  </div>
                </div>
                <div className="ev-flex">
                  <span aria-live="polite">
                    Record {index + 1} of {list.length}
                  </span>
                  {arrows}
                </div>
              </aside>
            )}
          </div>
          <footer>Sample records · September 2026</footer>
          {notice && (
            <div role="status" className="ev-toast">
              {notice}
            </div>
          )}
          <dialog
            ref={ref}
            aria-labelledby="ev-dialog-title"
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") move(1);
              if (e.key === "ArrowLeft") move(-1);
            }}
          >
            <div className="ev-flex">
              <b id="ev-dialog-title">
                Record {index + 1} of {list.length} · {dates[day]}
              </b>
              <button
                aria-label="Close record"
                onClick={() => ref.current?.close()}
              >
                <X />
              </button>
            </div>
            {active && (
              <>
                {art}
                <section>
                  {record}
                  <dl>
                    <dt>Source</dt>
                    <dd>{providers[active[1]].label}</dd>
                    <dt>Added by</dt>
                    <dd>
                      {
                        [
                          "You · GitHub event",
                          "You · Shared link",
                          "Worktivity · Automatic",
                          "You · Task update",
                        ][active[1]]
                      }
                    </dd>
                    <dt>Recorded</dt>
                    <dd>
                      {dates[day]} · {active[0]} GMT
                    </dd>
                  </dl>
                  <small>{foot(active)}</small>
                </section>
                <div className="ev-flex">
                  <span>Sample record</span>
                  {arrows}
                </div>
              </>
            )}
          </dialog>
        </main>
      </div>
    </div>
  );
}
