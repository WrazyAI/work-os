import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  History,
  Mic,
  Moon,
  Sun,
  Plus,
  SquarePen,
  X,
  Volume2,
  Pause,
  Monitor,
  MessageCircle,
  Layers,
  CalendarDays,
  Radio,
  Minus,
} from "lucide-react";
import { StudioOtto } from "./StudioOtto";
import "./otto-paper.css";

const params = new URLSearchParams(location.search);
const reminders = [
  ["Check-in", "How’s the launch going?", "It’s been an hour since your last update.", "Share progress"],
  ["Recap", "Your recap is ready", "Review your work on the client portal from 2 to 3 PM.", "Read recap"],
  ["Reminder", "Portal walkthrough", "Starts in 10 minutes. Want a quick look at what’s left?", "See tasks"],
  ["Connection", "You’re offline", "I’ll keep your draft here while you reconnect.", "Retry"],
];
const dates = ["Wed, May 13", "Thu, May 14", "Fri, May 15"];
function Lines() {
  return (
    <svg
      aria-hidden="true"
      className="op-lines"
      viewBox="0 0 200 100"
      fill="none"
      stroke="currentColor"
      strokeWidth=".75"
    >
      {Array.from({ length: 24 }, (_, i) => (
        <path key={i} d={`M-5 ${20 + i * 3} C85 ${160 - i * 7} 100 ${-80 + i * 6} 205 ${32 + i * 2}`} />
      ))}
    </svg>
  );
}
function Mark({ admin, full = false, busy = false }: { admin: boolean; full?: boolean; busy?: boolean }) {
  return (
    <span aria-hidden="true" className={full ? "op-mascot" : "op-mark"}>
      <StudioOtto
        mode={admin ? "admin" : "employee"}
        crop={full ? "full" : "head"}
        live={full}
        pose={busy ? "think" : "idle"}
      />
    </span>
  );
}
function Icon({ label, children, action }: { label: string; children: ReactNode; action: () => void }) {
  return (
    <button type="button" className="op-icon" aria-label={label} title={label} onClick={action}>
      {children}
    </button>
  );
}
function Tabs({ labels, value, set }: { labels: string[]; value: number; set: (v: number) => void }) {
  return (
    <div className="op-tabs">
      {labels.map((label, i) => (
        <button key={label} aria-pressed={value === i} onClick={() => set(i)}>
          {label}
        </button>
      ))}
    </div>
  );
}
function Recaps({ admin }: { admin: boolean }) {
  const [notes, save] = useState(["", ""]);
  const [editing, edit] = useState(-1);
  const [playing, play] = useState(-1);
  const [done, review] = useState([false, false]);
  useEffect(() => {
    if (playing < 0) return;
    const id = setTimeout(() => play(-1), 4800);
    return () => clearTimeout(id);
  }, [playing]);
  return (
    <div className="op-recaps">
      <div className="op-pair">
        <strong>{admin ? "Team recaps" : "Today’s recaps"}</strong>
        <small>{done.filter(Boolean).length} of 2 reviewed</small>
      </div>
      {["Portal ready for mobile", "Updated the launch copy"].map((title, i) => (
        <article key={title}>
          <div className="op-stamp" aria-hidden="true">
            {done[i] ? <Check /> : <Layers />}
          </div>
          <div className="op-pair">
            <small>
              {admin ? (i ? "Ben Sato" : "Amara Okafor") + " · " : ""}
              {i ? "1 – 2 PM" : "2 – 3 PM"}
            </small>
            <b>{done[i] ? "Reviewed" : "For review"}</b>
          </div>
          <h3>{title}</h3>
          <p>
            {i
              ? "Rewrote the welcome screen and shared the draft for feedback."
              : "Fixed the navigation on small screens and checked the portal on two phones."}
          </p>
          <details>
            <summary>
              {i ? 1 : 2} source{i ? "" : "s"}
            </summary>
            {i ? "1:42 PM · Launch copy · Document edit" : "2:12 PM · Mobile navigation · Commit"}
            {!i && <div>2:54 PM · Mobile check · Task completed</div>}
          </details>
          {notes[i] && <p>Note · {notes[i]}</p>}
          {editing === i ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const value = new FormData(e.currentTarget).get("note");
                save(notes.map((v, j) => (j === i ? String(value).trim() : v)));
                edit(-1);
              }}
            >
              <textarea aria-label="Recap note" name="note" autoFocus defaultValue={notes[i]} />
              <button className="op-primary">Save note</button>
              <button type="button" onClick={() => edit(-1)}>
                Cancel
              </button>
            </form>
          ) : (
            <div className="op-actions">
              <button
                aria-pressed={done[i]}
                className="op-primary"
                onClick={() => review(done.map((v, j) => (i === j ? !v : v)))}
              >
                {done[i] ? "Undo review" : "Mark reviewed"}
              </button>
              <button onClick={() => edit(i)}>{notes[i] ? "Edit" : "Add"} note</button>
              <Icon label="Preview playback" action={() => play(playing === i ? -1 : i)}>
                {playing === i ? <Pause /> : <Volume2 />}
              </Icon>
            </div>
          )}
          {playing === i && (
            <div role="status" className="op-play">
              Playback preview · muted
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
type Turn = { question: string; answer: string };
function Panel({
  admin,
  floating,
  close,
  start,
  initialTab,
}: {
  admin: boolean;
  floating: boolean;
  close: () => void;
  start?: string;
  initialTab: number;
}) {
  const [tab, select] = useState(initialTab);
  const [menu, show] = useState("");
  const [draft, write] = useState(start || "");
  const [turns, update] = useState<Turn[]>([]);
  const [fresh, reset] = useState(false);
  const [busy, think] = useState(false);
  const [failed, fail] = useState(false);
  const [decision, decide] = useState("");
  const [date, choose] = useState(1);
  const scroll = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (scroll.current && !tab)
      scroll.current.scrollTop = floating && !turns.length ? 0 : scroll.current.scrollHeight;
  }, [turns, busy, tab, floating]);
  function send(q: string) {
    if (!q.trim() || busy) return;
    write("");
    show("");
    fail(false);
    think(true);
    const error = q === "Try a failed lookup";
    const answer = error
      ? "I couldn’t reach Tasks. No changes were made."
      : /finished the mobile check/i.test(q)
        ? "Thanks! That matches the mobile check in your latest recap. The walkthrough and release notes are still open."
        : /task|launch|portal/i.test(q)
          ? "Two launch tasks are still open. The mobile check is complete."
          : /recap/i.test(q)
            ? "Your latest recap covers the mobile check. Open Recaps to review it."
            : "This is a sample chat. Ask about launch tasks or open Recaps to see today’s work.";
    update((v) => [...v, { question: q.trim(), answer: "" }]);
    timer.current = window.setTimeout(() => {
      think(false);
      fail(error);
      update((v) => v.map((t, i) => (i === v.length - 1 ? { ...t, answer } : t)));
    }, 1050);
  }
  function restart(empty: boolean) {
    clearTimeout(timer.current);
    think(false);
    fail(false);
    show("");
    select(0);
    reset(empty);
    update([]);
    decide("");
    choose(1);
    write("");
  }
  function reply(content: ReactNode) {
    return (
      <div className="op-reply">
        <Mark admin={admin} />
        <div>{content}</div>
      </div>
    );
  }
  return (
    <section
      className={"op-panel" + (floating ? " op-small" : "")}
      aria-label={floating ? "Floating conversation" : "In-app conversation"}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (menu) show("");
          else close();
        }
      }}
    >
      <header>
        <Lines />
        <Mark admin={admin} busy={busy} />
        <div>
          <strong>Otto</strong>
          <small>
            <i />
            {admin ? "Admin" : floating ? "On shift" : "Personal"}
          </small>
        </div>
        <Icon label="Chat history" action={() => show(menu === "History" ? "" : "History")}>
          <History />
        </Icon>
        <Icon label="New chat" action={() => restart(true)}>
          <SquarePen />
        </Icon>
        <Icon label="Minimize" action={close}>
          {floating ? <X /> : <Minus />}
        </Icon>
      </header>
      <div className="op-nav">
        <Tabs
          labels={[floating || admin ? "Chat" : "Updates", "Recaps"]}
          value={tab}
          set={(v) => {
            show("");
            select(v);
          }}
        />
        <small>Today · 3:08 PM</small>
      </div>
      <div className="op-scroll" ref={scroll} hidden={!!tab} role="log" aria-label="Conversation">
        {!fresh && (
          <>
            <div className="op-mine">
              {admin ? "What’s left for Amara’s launch?" : "What’s left for the portal launch?"}
            </div>
            {reply(
              <>
                <details className="op-tools">
                  <summary>
                    <Check />
                    Checked 6 tasks <ChevronDown />
                  </summary>
                  <div className="op-trace">
                    <span>Read launch list · 3:07 PM</span>
                    <span>4 completed · 2 open</span>
                    <span>Read only · No changes</span>
                  </div>
                </details>
                <p>Two to go. The mobile check is done.</p>
                <ul>
                  <li>
                    Portal walkthrough <small>Today</small>
                  </li>
                  <li>
                    Publish release notes <small>Friday</small>
                  </li>
                </ul>
              </>,
            )}
            <div className="op-mine">Move the walkthrough to tomorrow.</div>
            {reply(
              <div className="op-slip">
                <div className="op-pair">
                  <span className="op-cal">
                    <CalendarDays />
                  </span>
                  <div>
                    <small>Change due date</small>
                    <strong>Portal walkthrough</strong>
                  </div>
                </div>
                <div className="op-dates">
                  {dates[0]} <ArrowRight />
                  {!decision ? (
                    <label>
                      <select aria-label="New due date" value={date} onChange={(e) => choose(+e.target.value)}>
                        <option value="1">{dates[1]}</option>
                        <option value="2">{dates[2]}</option>
                      </select>
                      <ChevronDown />
                    </label>
                  ) : (
                    dates[date]
                  )}
                </div>
                {decision ? (
                  <div className="op-pair" role="status">
                    {decision}
                    <button onClick={() => decide("")}>Reset</button>
                  </div>
                ) : (
                  <div className="op-actions">
                    <button className="op-primary" onClick={() => decide("Approved in preview")}>
                      Approve change
                    </button>
                    <button onClick={() => decide("Change skipped")}>Skip</button>
                  </div>
                )}
              </div>,
            )}
          </>
        )}
        {fresh && !turns.length && (
          <div className="op-blank">
            <Mark admin={admin} />
            <h2>What’s on your mind?</h2>
            <button onClick={() => send("Show launch tasks")}>
              Show launch tasks <ArrowRight />
            </button>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className="op-turn">
            <div className="op-mine">{t.question}</div>
            {reply(
              t.answer ? (
                <>
                  {t.answer}
                  {failed && i === turns.length - 1 && (
                    <button onClick={() => send("Show launch tasks")}>
                      Retry <ArrowRight />
                    </button>
                  )}
                </>
              ) : (
                <span role="status">Checking…</span>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="op-scroll" hidden={!tab}>
        <Recaps admin={admin} />
      </div>
      {!tab && (
        <form
          className="op-compose"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <Icon label="Quick prompts" action={() => show(menu === "Quick prompts" ? "" : "Quick prompts")}>
            <Plus />
          </Icon>
          <input
            ref={field}
            value={draft}
            onChange={(e) => write(e.target.value)}
            aria-label="Message Otto"
            placeholder="Ask Otto anything…"
          />
          <Icon
            label="Preview dictation"
            action={() => {
              write("Show my launch tasks");
              field.current?.focus();
              show("Sample dictation");
            }}
          >
            <Mic />
          </Icon>
          <button aria-label="Send" className="op-send" type="submit" disabled={busy || !draft.trim()}>
            <ArrowUp />
          </button>
        </form>
      )}
      {menu && (
        <aside className={menu === "History" ? "op-history" : ""}>
          <div className="op-pair">
            <strong>{menu}</strong>
            <Icon label="Close menu" action={() => show("")}>
              <X />
            </Icon>
          </div>
          {menu === "History" ? (
            <>
              <button onClick={() => restart(false)}>Restore launch conversation</button>
              <button
                onClick={() => {
                  restart(true);
                  update([{ question: "My last recap?", answer: "Your latest recap covers the mobile check." }]);
                }}
              >
                Mobile check
              </button>
            </>
          ) : menu === "Sample dictation" ? (
            <small>Sample text inserted. Microphone off.</small>
          ) : (
            ["Show launch tasks", "Summarize my recap", "Try a failed lookup"].map((q) => (
              <button key={q} onClick={() => send(q)}>
                {q}
                <ArrowRight />
              </button>
            ))
          )}
        </aside>
      )}
    </section>
  );
}
export default function OttoPaper() {
  const [edition, set] = useState(+(params.get("edition") === "postscript"));
  const [admin, role] = useState(+(params.get("mode") === "admin"));
  const [dark, theme] = useState(params.get("theme") === "dark");
  const [mobile, surface] = useState(+(params.get("surface") === "floating"));
  const [alert, step] = useState(0);
  const [state, change] = useState(params.has("open") ? "chat" : "alert");
  const [mini, minimize] = useState(false);
  const [kind, title, body, cta] = reminders[alert];
  const [target, go] = useState(-1);
  function cycle(n: number) {
    step((alert + n + reminders.length) % reminders.length);
    change("alert");
  }
  function launch(i: number) {
    go(i);
    change("chat");
  }
  return (
    <main
      className="op-demo"
      data-edition={edition ? "postscript" : "relay"}
      data-dark={dark}
      data-mobile={mobile}
    >
      <nav>
        <div className="op-brand">
          <Radio />
          Otto
        </div>
        <Tabs labels={["A  Relay", "B  Postscript"]} value={edition} set={set} />
        <div className="op-spacer" />
        <Tabs
          labels={["Employee", "Admin"]}
          value={admin}
          set={(v) => {
            role(v);
            go(-1);
            change("alert");
            minimize(false);
          }}
        />
        <Icon label="Toggle theme" action={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </Icon>
      </nav>
      <div className="op-switch">
        <Tabs labels={["In app", "Floating"]} value={mobile} set={surface} />
      </div>
      <div className="op-stage" key={admin}>
        <section className="op-app">
          <div className="op-label">
            <Monitor />
            In app
          </div>
          <div hidden={mini}>
            <Panel
              admin={!!admin}
              floating={false}
              close={() => minimize(true)}
              initialTab={+(params.get("tab") === "recaps")}
            />
          </div>
          {mini && (
            <button className="op-launch" onClick={() => minimize(false)}>
              <Mark admin={!!admin} />
              Ask Otto
            </button>
          )}
        </section>
        <section className="op-desktop">
          <div className="op-label">
            <MessageCircle />
            Floating Otto
          </div>
          <div className="op-float">
            {state === "chat" ? (
              <Panel
                key={target}
                admin={!!admin}
                floating
                close={() => change("alert")}
                initialTab={+(target === 1)}
                start={target === 0 ? "I finished the mobile check." : ""}
              />
            ) : (
              <>
                {state === "alert" ? (
                  <article className="op-alert" key={alert}>
                    <span className="op-sunburst" aria-hidden="true" />
                    <div className="op-pair">
                      <span>
                        {alert === 1 ? <Layers /> : <Clock3 />}
                        {kind}
                      </span>
                      <small>Just now</small>
                      <Icon label="Dismiss" action={() => change("dismissed")}>
                        <X />
                      </Icon>
                    </div>
                    <h2>
                      {admin && alert === 1
                        ? "Team recap ready"
                        : admin && alert === 0
                          ? "Time for a team check?"
                          : title}
                    </h2>
                    <p>
                      {admin && alert === 0
                        ? "Two people have shared an update."
                        : admin && alert === 1
                          ? "Review Amara’s client portal work from 2 to 3 PM."
                          : body}
                    </p>
                    <div className="op-actions">
                      <button
                        className="op-primary"
                        onClick={() => (alert === 3 ? cycle(1) : launch(admin && alert === 0 ? 1 : alert))}
                      >
                        {admin && alert === 0 ? "Read recaps" : cta}
                        <ArrowRight />
                      </button>
                      <button onClick={() => change("later")}>Later</button>
                    </div>
                  </article>
                ) : (
                  <button className="op-launch" onClick={() => change("alert")}>
                    {state === "later" ? "Snoozed" : "Dismissed"} · Undo
                  </button>
                )}
              </>
            )}
            <button
              className="op-otto"
              aria-label="Toggle floating chat"
              onClick={() => (state === "chat" ? change("alert") : launch(-1))}
            >
              <Mark admin={!!admin} full />
            </button>
          </div>
          <div className="op-cycle">
            <Icon label="Previous alert" action={() => cycle(-1)}>
              <ChevronLeft />
            </Icon>
            Alert {alert + 1} of {reminders.length}
            <Icon label="Next alert" action={() => cycle(1)}>
              <ChevronRight />
            </Icon>
          </div>
        </section>
      </div>
      <footer>Interactive preview · Sample conversations and actions only</footer>
    </main>
  );
}
