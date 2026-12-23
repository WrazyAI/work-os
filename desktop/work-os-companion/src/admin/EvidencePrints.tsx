import { useState, useMemo, useRef, useLayoutEffect } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  Moon,
  Sun,
  LockKeyhole,
  Phone,
  Mail,
  MessageSquare,
  GitPullRequest,
  Monitor,
  Video,
  SlidersHorizontal,
  CalendarDays,
  Plug,
  Files,
  Grid2X2,
  NotebookText,
  X,
  FolderOpen,
} from "lucide-react";
import { PersonMark } from "@wrazy/work-os-shared/ui/Portrait";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { PEOPLE } from "./adminFixtures";
import { Drawer, AdminRowsSkeleton } from "./ui";
import { evidenceShortDate as short } from "./evidenceModel";
import { PaperDatePicker } from "../PaperDatePicker";
import { kinds, sources, sampleEntries, type Entry } from "./evidencePrintSamples";
import { PrintArt } from "./EvidencePrintArt";
import "./evidence-prints.css";

const editions = ["Casefile", "Reel", "Cabinet"] as const;
export const evidenceEdition = (id: string | null) => editions.find((e) => e.toLowerCase() === id);
const roster = [...PEOPLE, { id: "other", name: "No employee", role: "Automation & unknown" }];
const views = ["Records", "Coverage", "Recaps", "Connections"] as const;
const tabs = [Files, Grid2X2, NotebookText, Plug];
function Kind({ row: r }: { row: Entry }) {
  const Icon =
    r.kind === "Calls"
      ? Phone
      : r.kind === "Emails"
        ? Mail
        : r.kind === "Texts"
          ? MessageSquare
          : r.source === "Loom"
            ? Video
            : r.source === "GitHub"
              ? GitPullRequest
              : Monitor;
  return (
    <span className="ep-glyph" data-source={r.source}>
      <Icon size={18} aria-hidden />
    </span>
  );
}
function Face({ id, name }: { id: string; name: string }) {
  return id === "other" ? (
    <span className="ep-face">
      <Files size={18} />
    </span>
  ) : (
    <PersonMark className="ep-face" personId={id} name={name} />
  );
}
function Profile({ row: r }: { row: Entry }) {
  return (
    <div className="ep-profile">
      <Face id={r.person} name={r.name} />
      <span>
        <b>{r.name}</b>
        <small>
          {r.person === "other" ? "No employee attribution" : roster.find((p) => p.id === r.person)?.role}
        </small>
      </span>
    </div>
  );
}
function Slip({ row: r }: { row: Entry }) {
  return (
    <div className="ep-slip">
      <div className="ep-title">
        <Kind row={r} />
        <div>
          <h2>{r.title}</h2>
          <small>
            {r.source} · {r.status}
          </small>
        </div>
      </div>
      <p>{r.note}</p>
      <Profile row={r} />
      <dl>
        {[
          ["Recorded", short(r.day) + " · " + r.time],
          ["Source", r.origin],
          ["Record ID", r.id],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {r.source === "Worktivity" && (
        <p className="ep-notice">
          <LockKeyhole size={16} />
          Screenshots are restricted. This sample contains no images.
        </p>
      )}
    </div>
  );
}
function Log({ rows, open }: { rows: Entry[]; open: (r: Entry) => void }) {
  const [limit, show] = useState(60);
  return (
    <div className="ep-log">
      {rows.slice(0, limit).map((r, i) => (
        <div key={r.id}>
          {r.day !== rows[i - 1]?.day && <h3>{date(r.day)}</h3>}
          <button onClick={() => open(r)}>
            <time>{r.time}</time>
            <Kind row={r} />
            <span>
              <b>{r.title}</b>
              <small>
                {r.source} · {r.status}
              </small>
            </span>
            <Profile row={r} />
            <ArrowUpRight size={17} />
          </button>
        </div>
      ))}
      {rows.length > limit && (
        <button className="ep-action" onClick={() => show(limit + 60)}>
          Show more
        </button>
      )}
    </div>
  );
}
type Props = {
  initial: (typeof editions)[number];
  snapshot: { scenario: string | null; at: Date };
  initialPerson: string | null;
  retry: () => void;
};
export function EvidencePrints({ initial, snapshot: { scenario, at }, initialPerson, retry }: Props) {
  const [edition, choose] = useState(initial);
  const [night, theme] = useState(() => new URLSearchParams(location.search).get("theme") === "dark");
  const [view, tab] = useState<(typeof views)[number]>("Records");
  const [person, setPerson] = useState(initialPerson ?? "");
  const [folder, setFolder] = useState("");
  const [source, setSource] = useState("");
  const [kind, setKind] = useState("");
  const [disputed, flag] = useState(false);
  const [query, search] = useState("");
  const [focus, pick] = useState("");
  const [day, selectDay] = useState("");
  const [filters, more] = useState(false);
  const [detail, inspect] = useState<Entry | null>(null);
  const { rows, days } = useMemo(() => sampleEntries(at, scenario), [at, scenario]);
  const [from, start] = useState(days[13]);
  const [to, end] = useState(days[0]);
  const dates = days.filter((d) => d >= from && d <= to).reverse();
  const base = rows.filter(
    (r) =>
      r.day >= from &&
      r.day <= to &&
      (!person || r.person === person) &&
      (!source || source === r.source) &&
      (!disputed || r.disputed) &&
      [r.title, r.name, r.id, r.source, r.note, r.origin, r.status]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const filtered = base.filter((r) => !kind || r.kind === kind);
  const list = filtered.filter((r) => (!day || r.day === day) && (!folder || r.person === folder));
  const current = list.find((r) => r.id === focus) ?? list[0];
  const index = list.indexOf(current);
  const active = !!(
    person ||
    source ||
    kind ||
    query ||
    day ||
    folder ||
    disputed ||
    from !== days[13] ||
    to !== days[0]
  );
  const queue = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = film.current;
    if (strip) strip.scrollLeft = strip.scrollWidth;
  }, [edition, view, from, to]);
  const selected = current?.id;
  useLayoutEffect(() => {
    const parent = queue.current,
      el = parent?.querySelector<HTMLElement>("[aria-current=true]");
    if (!el || !parent) return;
    if (el.offsetTop < parent.scrollTop) parent.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > parent.scrollTop + parent.clientHeight)
      parent.scrollTop = el.offsetTop + el.offsetHeight - parent.clientHeight;
  }, [selected, edition, view, list.length]);
  function clearScope() {
    selectDay("");
    setFolder("");
    pick("");
  }
  function reset() {
    clearScope();
    setKind("");
    setSource("");
    setPerson("");
    search("");
    flag(false);
    start(days[13]);
    end(days[0]);
  }
  function change(e: Props["initial"], dark: boolean) {
    const url = new URL(location.href);
    url.searchParams.set("edition", e.toLowerCase());
    url.searchParams.set("theme", dark ? "dark" : "light");
    history.replaceState(history.state, "", url);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    choose(e);
    theme(dark);
    if (e !== edition) {
      clearScope();
      tab("Records");
    }
  }
  const kindsBar = (
    <div className="ep-kinds" role="group" aria-label="Record kind">
      {["", ...kinds].map((k) => (
        <button
          key={k}
          aria-pressed={kind === k}
          onClick={() => {
            clearScope();
            setKind(k);
          }}
        >
          {k || "All"} <span>{k ? base.filter((r) => r.kind === k).length : base.length}</span>
        </button>
      ))}
    </div>
  );
  const groups = roster
    .map((p) => ({ ...p, items: filtered.filter((r) => r.person === p.id) }))
    .filter((p) => p.items.length);
  const empty = (
    <div className="ep-empty">
      <FolderOpen size={31} />
      <h2>{active ? "No matching records" : "No evidence recorded"}</h2>
      {active && <button onClick={reset}>Clear filters</button>}
    </div>
  );
  const count = (d: string) => filtered.filter((r) => r.day === d).length;
  const peak = Math.max(1, ...dates.map(count));
  if (scenario === "loading") return <AdminRowsSkeleton label="Loading evidence" rows={8} leading />;
  if (scenario === "error")
    return (
      <section className="ep ep-empty" role="alert">
        Evidence couldn’t load.<button onClick={retry}>Retry</button>
      </section>
    );
  return (
    <section className="ep" data-edition={edition}>
      <div className="ep-top">
        <nav aria-label="Evidence sections">
          {views.map((v, i) => {
            const Icon = tabs[i];
            return (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => {
                  tab(v);
                  clearScope();
                }}
              >
                <Icon size={15} />
                {v}
              </button>
            );
          })}
        </nav>
        <div className="ep-choice">
          <div role="group" aria-label="Prototype">
            {editions.map((e) => (
              <button key={e} aria-pressed={edition === e} onClick={() => change(e, night)}>
                {e}
              </button>
            ))}
          </div>
          <button aria-label="Dark theme" aria-pressed={night} onClick={() => change(edition, !night)}>
            {night ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>
      {view !== "Connections" && (
        <>
          <div className="ep-tools">
            <label>
              <Search size={17} />
              <input
                type="search"
                placeholder="Search evidence"
                aria-label="Search evidence"
                value={query}
                onChange={(e) => {
                  clearScope();
                  search(e.target.value);
                }}
              />
            </label>
            <select
              aria-label="Employee"
              value={person}
              onChange={(e) => {
                clearScope();
                setPerson(e.target.value);
              }}
            >
              <option value="">All people</option>
              {roster.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Source"
              value={source}
              onChange={(e) => {
                clearScope();
                setSource(e.target.value);
              }}
            >
              <option value="">All sources</option>
              {sources.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              aria-label={"Dates and filters, " + short(from) + " – " + short(to)}
              aria-expanded={filters}
              onClick={() => more(!filters)}
            >
              <CalendarDays size={16} />
              {short(from)} – {short(to)} <SlidersHorizontal size={15} />
            </button>
            {active && (
              <button aria-label="Clear all filters" onClick={reset}>
                <X size={16} />
              </button>
            )}
          </div>
          {filters && (
            <div className="ep-filters">
              <span>From</span>
              <PaperDatePicker
                label="From"
                clearable={false}
                value={from}
                min={days[13]}
                max={to}
                onChange={(v) => {
                  clearScope();
                  start(v);
                }}
              />
              <span>Through</span>
              <PaperDatePicker
                label="Through"
                clearable={false}
                value={to}
                min={from}
                max={days[0]}
                onChange={(v) => {
                  clearScope();
                  end(v);
                }}
              />
              <button
                aria-pressed={disputed}
                onClick={() => {
                  clearScope();
                  flag(!disputed);
                }}
              >
                Disputed only
              </button>
              <button onClick={reset}>Reset</button>
              <button onClick={() => more(false)}>Done</button>
            </div>
          )}
          {view === "Records" && kindsBar}
          {view !== "Records" && kind && (
            <button className="ep-reset" onClick={() => setKind("")}>
              {kind} <X size={14} />
            </button>
          )}
        </>
      )}
      {view === "Connections" ? (
        <div className="ep-links">
          <h2>Evidence sources</h2>
          <p>Sample connections · Read only</p>
          {sources.map((s) => (
            <details key={s}>
              <summary>
                {s}
                <b>{rows.filter((r) => r.source === s).length} records</b>
                <ChevronDown size={16} />
              </summary>
              <p>
                {s === "GitHub"
                  ? "Pull requests, reviews and workflow runs"
                  : s === "GoHighLevel"
                    ? "Calls, emails and texts. Automated actions are kept separate."
                    : s === "Loom"
                      ? "Recorded walkthroughs and handoffs"
                      : "App activity for context. Screenshots remain restricted."}
              </p>
              {roster.map((p) => {
                const n = rows.filter((r) => r.source === s && r.person === p.id).length;
                return n ? (
                  <div key={p.id}>
                    {p.name}
                    <b>{n}</b>
                  </div>
                ) : null;
              })}
            </details>
          ))}
        </div>
      ) : !filtered.length ? (
        empty
      ) : view === "Coverage" ? (
        <div className="ep-coverage">
          <h2>Records by day</h2>
          <p>Choose a count to inspect the records.</p>
          <div className="ep-scroll">
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  {dates.map((d) => (
                    <th key={d}>{short(d)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((p) => (
                  <tr key={p.id}>
                    <th>{p.name}</th>
                    {dates.map((d) => {
                      const n = p.items.filter((r) => r.day === d).length;
                      return (
                        <td key={d}>
                          <button
                            disabled={!n}
                            aria-label={p.name + ", " + date(d) + ", " + n + " records"}
                            onClick={() => {
                              setPerson(p.id);
                              selectDay(d);
                              if (edition === "Cabinet") setFolder(p.id);
                              tab("Records");
                            }}
                          >
                            {n || "–"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : view === "Recaps" ? (
        <div className="ep-links">
          <h2>Activity recaps</h2>
          <p>Sample summaries grouped by employee and day. Activity alone does not establish completion.</p>
          {groups
            .filter((p) => p.id !== "other")
            .map((p) => (
              <details key={p.id}>
                <summary>
                  <Face {...p} />
                  {p.name}
                  <b>{new Set(p.items.map((r) => r.day)).size} days</b>
                  <ChevronDown size={16} />
                </summary>
                {[...new Set(p.items.map((r) => r.day))].map((d) => {
                  const items = p.items.filter((r) => r.day === d);
                  return (
                    <div key={d}>
                      <span>
                        <b>{short(d)}</b> · {items.map((r) => r.title).join(" · ")}
                      </span>
                      <button
                        onClick={() => {
                          setPerson(p.id);
                          selectDay(d);
                          if (edition === "Cabinet") setFolder(p.id);
                          tab("Records");
                        }}
                      >
                        Records <ArrowRight size={15} />
                      </button>
                    </div>
                  );
                })}
              </details>
            ))}
          {groups.every((p) => p.id === "other") && <p>No employee recaps for these records.</p>}
        </div>
      ) : (
        <>
          {(day || folder) && (
            <button className="ep-reset" onClick={clearScope}>
              <ArrowLeft size={16} /> {day ? date(day) : roster.find((p) => p.id === folder)?.name} · Show all
            </button>
          )}
          {edition === "Casefile" && current ? (
            <div className="ep-case">
              <div className="ep-queue" ref={queue}>
                {list.map((r, i) => (
                  <div key={r.id}>
                    {r.day !== list[i - 1]?.day && <h3>{date(r.day)}</h3>}
                    <button
                      aria-current={r === current}
                      onKeyDown={(event) => {
                        const next = (
                          { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: list.length - 1 } as Record<
                            string,
                            number
                          >
                        )[event.key];
                        if (next === undefined) return;
                        event.preventDefault();
                        if (!list[next]) return;
                        pick(list[next].id);
                        queue.current
                          ?.querySelectorAll<HTMLButtonElement>("button")
                          [next]?.focus({ preventScroll: true });
                      }}
                      onClick={() => {
                        pick(r.id);
                        if (matchMedia("(max-width:820px)").matches) inspect(r);
                      }}
                    >
                      <Kind row={r} />
                      <span>
                        <b>{r.title}</b>
                        <small>
                          {r.name} · {r.source}
                        </small>
                      </span>
                      <time>{r.time}</time>
                    </button>
                  </div>
                ))}
              </div>
              <div className="ep-file">
                <div className="ep-filetop">
                  <b>Record</b>
                  <span>
                    {index + 1} / {list.length}
                  </span>
                  <button aria-label="Previous record" disabled={!index} onClick={() => pick(list[index - 1].id)}>
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    aria-label="Next record"
                    disabled={index === list.length - 1}
                    onClick={() => pick(list[index + 1].id)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
                <div className="ep-cover">
                  <div>
                    <span>{current.source}</span>
                    <h2>{current.title}</h2>
                  </div>
                  <PrintArt />
                </div>
                <Slip row={current} />
                <button className="ep-action" onClick={() => inspect(current)}>
                  Inspect record <ArrowUpRight size={16} />
                </button>
              </div>
            </div>
          ) : edition === "Reel" ? (
            <>
              <div className="ep-reel">
                <div>
                  <b>Recorded events</b>
                  <strong>{list.length}</strong>
                  <span>{day ? date(day) : dates.length + (dates.length === 1 ? " day" : " days")}</span>
                  <PrintArt film />
                </div>
                <div className="ep-track" ref={film}>
                  {dates.map((d) => (
                    <button
                      key={d}
                      disabled={!count(d)}
                      aria-pressed={d === day}
                      aria-label={date(d) + ", " + count(d) + " records"}
                      onClick={() => selectDay(day === d ? "" : d)}
                    >
                      <span style={{ height: (count(d) / peak) * 72 + "%" }}>
                        <b>{count(d)}</b>
                      </span>
                      <small>{Number(d.slice(-2))}</small>
                    </button>
                  ))}
                </div>
              </div>
              <Log key={day + query + person + kind + source} rows={list} open={inspect} />
            </>
          ) : edition === "Cabinet" && !folder ? (
            <div className="ep-cabinet">
              {groups.map((p) => (
                <button key={p.id} onClick={() => setFolder(p.id)}>
                  <div className="ep-tab">
                    <Face {...p} />
                    <span>
                      {p.items.length} {p.items.length === 1 ? "record" : "records"}
                    </span>
                  </div>
                  <div className="ep-pocket">
                    <h2>{p.name}</h2>
                    <span>{p.role}</span>
                    <div>
                      <b>{[...new Set(p.items.map((r) => r.source))].join(" · ")}</b>
                      <ArrowUpRight size={19} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <Log rows={list} open={inspect} />
          )}
        </>
      )}
      <footer>Sample records · Times in UTC</footer>
      <Drawer
        open={!!detail}
        onClose={() => inspect(null)}
        title="Evidence record"
        subtitle={detail ? date(detail.day) + " · " + detail.time + " UTC" : ""}
        backdropClassName="ep-drawer"
      >
        {detail && (
          <>
            <Slip row={detail} />
            <div className="ep-trace">
              <h3>Attribution</h3>
              <p>
                {detail.person === "other"
                  ? "No verified employee. This record is excluded from employee credit."
                  : detail.kind === "Context"
                    ? "Activity context only. This is not proof of task completion."
                    : "Linked to " + detail.name + " through " + detail.source + "."}
              </p>
            </div>
            <div className="ep-receipt">
              <span aria-hidden="true" />
              <small>Read-only sample · No provider requests</small>
            </div>
          </>
        )}
      </Drawer>
    </section>
  );
}
