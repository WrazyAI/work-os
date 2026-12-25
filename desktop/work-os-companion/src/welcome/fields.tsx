import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Check, ChevronDown, CircleAlert, Copy } from "lucide-react";
import { supportedTimezones, timezoneLabel } from "@wrazy/work-os-shared/timezones";
import "./base.css";
import { isReduced } from "./behind";
import type { Journey } from "./setup";
import { FAILURE_COPY, firstName } from "./setup";

export function useReduced() {
  return isReduced();
}

/** Tracks an element's box so artwork can be laid out in real pixels. */
export function useSize<T extends HTMLElement>(): [RefObject<T | null>, { width: number; height: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 1000, height: 934 });
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setSize((now) => (now.width === node.clientWidth && now.height === node.clientHeight ? now : { width: node.clientWidth, height: node.clientHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

/** The screen being left stays in the page for a moment; never focus that one. */
const live = (root: HTMLElement | null, selector: string) => [...(root?.querySelectorAll<HTMLElement>(selector) ?? [])].find((node) => !node.closest("[inert]"));

/** Moves the reading position when the step changes, and to a field that needs
 *  an answer. Never on first paint, which would steal the window's focus. */
export function useStepFocus(j: Pick<Journey, "problem"> & { step: string }, root: RefObject<HTMLElement | null>) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const frame = requestAnimationFrame(() => live(root.current, "[data-step-heading]")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [j.step, root]);
  useEffect(() => {
    if (!j.problem) return;
    const target = live(root.current, `[data-field="${j.problem.field}"]`);
    const control = target?.matches("input, button, textarea, [role='button']") ? target : target?.querySelector<HTMLElement>("input, button, textarea") ?? target;
    control?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [j.problem, root]);
}

/** Keeps the screen being left on stage, with its own state, while it exits. */
export function useDeparting(step: string, node: ReactNode, ms: number) {
  const last = useRef({ step, node });
  const [old, setOld] = useState<{ step: string; node: ReactNode } | null>(null);
  useLayoutEffect(() => {
    if (last.current.step !== step) setOld(last.current);
    last.current = { step, node };
  });
  useEffect(() => {
    if (!old) return;
    const id = setTimeout(() => setOld(null), isReduced() ? 0 : ms);
    return () => clearTimeout(id);
  }, [old, ms]);
  return old && old.step !== step ? old : null;
}

/** Arrow keys move focus inside a radio group made of buttons. */
export function rove(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  const options = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const next = options[(options.indexOf(document.activeElement as HTMLElement) + step + options.length) % options.length];
  if (next) { event.preventDefault(); next.focus(); }
}

export function Problem({ j, field }: { j: Pick<Journey, "problem">; field: string }) {
  if (j.problem?.field !== field) return null;
  return <p className="f-problem" id={`problem-${field}`} role="alert"><CircleAlert size={15} aria-hidden="true" />{j.problem.message}</p>;
}
export const invalid = (j: Pick<Journey, "problem">, field: string) => (j.problem?.field === field ? { "aria-invalid": true, "aria-describedby": `problem-${field}` } as const : {});

/** Two frames of status: what is saved and, when it is not, what that means. */
export function SaveNote({ j }: { j: Pick<Journey, "save"> & Partial<Pick<Journey, "resolveConflict" | "retrySave">> }) {
  const text = { saved: "Saved", saving: "Saving", offline: "Offline. Saved on this computer and sent when you’re back.", conflict: "Changed on another device.", failed: "Not saved. Your change is still here." }[j.save];
  return <span className="f-save" data-state={j.save} role="status"><i aria-hidden="true" /><span>{text}</span>{j.save === "conflict" && <button type="button" onClick={j.resolveConflict}>Load latest</button>}{j.save === "failed" && j.retrySave && <button type="button" onClick={j.retrySave}>Try again</button>}</span>;
}

export function Switch({ checked, onChange, children, detail }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode; detail?: ReactNode }) {
  return <label className="f-switch"><input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} /><i aria-hidden="true" /><span><b>{children}</b>{detail && <small>{detail}</small>}</span></label>;
}

/** Search by city; the stored value stays the IANA name. */
export function TimezonePicker({ value, onChange, j, label = "Timezone", inline = false }: { value: string; onChange: (zone: string) => void; j: Journey; label?: string; inline?: boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const zones = useMemo(() => supportedTimezones(), []);
  const wanted = text.trim().toLowerCase().replace(/\s+/g, "_");
  const options = useMemo(() => zones.filter((zone) => zone.toLowerCase().includes(wanted)).sort((a, b) => Number(b === value) - Number(a === value)).slice(0, 40), [wanted, zones, value]);
  useEffect(() => { if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" }); }, [active, open]);
  const choose = (zone?: string) => { if (!zone) return; onChange(zone); setOpen(false); setText(""); };
  return <div className={`f-zone${inline ? " is-inline" : ""}`} data-field="timezone" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setText(""); } }}>
    <label htmlFor={id}>{label}</label>
    <input id={id} role="combobox" autoComplete="off" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
      value={open ? text : value ? timezoneLabel(value) : ""} placeholder={open && value ? timezoneLabel(value) : "Search for your city"} {...invalid(j, "timezone")}
      onFocus={() => { setText(""); setActive(0); setOpen(true); }} onClick={() => setOpen(true)}
      onChange={(event) => { setText(event.target.value); setActive(0); setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); setActive((now) => Math.max(0, Math.min(options.length - 1, now + (event.key === "ArrowDown" ? 1 : -1)))); }
        else if (event.key === "Enter" && open) { event.preventDefault(); choose(options[active]); }
        else if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); setText(""); }
      }} />
    {open && <ul id={`${id}-list`} ref={list} role="listbox" aria-label={label}>
      {options.map((zone, index) => <li key={zone} id={`${id}-${index}`} role="option" aria-selected={zone === value} data-active={index === active || undefined}
        onPointerDown={(event) => { event.preventDefault(); choose(zone); }} onPointerMove={() => setActive(index)}><span>{timezoneLabel(zone)}</span>{zone === value && <Check size={14} aria-hidden="true" />}</li>)}
      {!options.length && <li className="is-empty">No city matches that.</li>}
    </ul>}
    <Problem j={j} field="timezone" />
  </div>;
}

/** A disclosure that opens over the page and gives focus back when it closes. */
export function Slip({ label, trigger, children, className = "", wide = false, ...rest }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; className?: string; wide?: boolean } & Record<string, unknown>) {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); button.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const box = panel.current!.getBoundingClientRect();
    const over = box.right - (document.documentElement.clientWidth - 16);
    setShift(over > 0 ? -over : box.left < 16 ? 16 - box.left : 0);
    (panel.current!.querySelector<HTMLElement>('[aria-checked="true"], [aria-pressed="true"]') ?? panel.current!.querySelector<HTMLElement>("button, input"))?.focus();
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => { document.removeEventListener("pointerdown", away); setShift(0); };
  }, [open]);
  return <span className={`slip ${className}`} ref={root} onKeyDown={(event) => { if (event.key === "Escape" && open) { event.stopPropagation(); close(); } }}
    onBlur={(event) => { if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    {/* A real button cannot wrap across lines, and these sit inside a sentence. */}
    <span role="button" tabIndex={0} ref={button} className="slip-trigger" aria-expanded={open} aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(!open)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(!open); } }} {...rest}>{trigger}</span>
    {open && <div ref={panel} className="slip-panel" data-wide={wide || undefined} role="dialog" aria-label={label} style={{ marginLeft: shift }}>{children(close)}</div>}
  </span>;
}

/** Says it copied only once it has. */
function CopyButton({ text, label, done }: { text: string | (() => Promise<string>); label: string; done: string }) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(typeof text === "string" ? text : await text()); setState("copied"); } catch { setState("failed"); }
  };
  return <><button type="button" className="b-quiet" onClick={() => void copy()}>{state === "copied" ? <Check size={15} /> : <Copy size={15} />}{state === "copied" ? done : label}</button>
    {state === "failed" && <span role="alert">That didn’t copy. Try again.</span>}</>;
}

/** What to do about a detail only the organization can change. The note is copied
 *  to the clipboard; nothing is sent. */
export function SomethingWrong({ j, settled = false }: { j: Journey; settled?: boolean }) {
  const who = j.workspace.managers[0] ? firstName(j.workspace.managers[0]) : "";
  const note = `Hi${who ? ` ${who}` : ""}, some of my Work OS details need a correction.\nWork email: ${j.form.email}\nRole: ${j.workspace.role ?? "not set"}\nTeam: ${j.workspace.teams.join(", ") || "not set"}\nManager: ${j.workspace.managers.join(", ") || "not set"}\nWhat should change: `;
  return <details className="f-wrong">
    <summary>Something here is wrong <ChevronDown size={14} aria-hidden="true" /></summary>
    <div><p>Only a workspace administrator can change these.{!settled && " You can finish setup now and they can correct it after."}</p>
      <CopyButton text={note} label="Copy a note to send" done="Copied" /></div>
  </details>;
}

/** The sign-in round trip as three real stages. */
export function SignInSteps({ j }: { j: Journey }) {
  const at = { idle: 0, opening: 0, waiting: 1, finishing: 2, connected: 3, failed: 0 }[j.auth.phase];
  const steps = ["Your browser opens", "Sign in and approve this computer", "Come back here. It finishes by itself"];
  return <ol className="f-steps">{steps.map((text, index) => <li key={text} data-state={index < at ? "done" : index === at ? "now" : "next"} aria-current={index === at ? "step" : undefined}>
    <i aria-hidden="true">{index < at ? <Check size={13} strokeWidth={3} /> : index + 1}</i><span>{text}{index < at && <span className="sr-only"> (done)</span>}</span></li>)}</ol>;
}

/** One place for every connect-screen action, so all three studies offer the
 *  same recovery. */
export function ConnectActions({ j }: { j: Journey }) {
  const { phase, failure, slow } = j.auth;
  const copy = <CopyButton text={j.signInLink} label="Copy sign-in link" done="Link copied" />;
  if (phase === "waiting") return <div className="f-actions">
    <button type="button" className="b-main" onClick={j.reopen}>Reopen browser</button>
    <button type="button" className="b-quiet" onClick={j.stopWaiting}>Stop connecting</button>
    {slow && <div className="f-slow" role="status"><p><b>Still waiting.</b> Check that the Work OS tab is open and that you chose Authorize device.</p>{copy}</div>}
  </div>;
  if (phase === "connected") return null;
  const busy = phase === "opening" || phase === "finishing";
  return <div className="f-actions">
    <button type="button" className="b-main" disabled={busy} onClick={j.connect}>{busy && <i className="f-busy" aria-hidden="true" />}{phase === "opening" ? "Opening your browser" : phase === "finishing" ? "Finishing up" : phase === "failed" ? FAILURE_COPY[failure!].action : j.notice ? "Reconnect" : "Connect workspace"}</button>
    {phase === "failed" && failure === "browser" && copy}
    {phase === "finishing" && slow && <div className="f-slow" role="status"><p><b>You’re signed in.</b> Your workspace is taking longer than usual to answer.</p><button type="button" className="b-quiet" onClick={j.connect}>Try again</button></div>}
  </div>;
}

export function AdvancedConnection({ j }: { j: Pick<Journey, "server"> }) {
  const id = useId();
  const [value, setValue] = useState(j.server.address);
  const [state, setState] = useState<{ bad: boolean; text: string } | null>(null);
  // It is read from this computer, so it can arrive after the page.
  useEffect(() => setValue(j.server.address), [j.server.address]);
  const save = async () => {
    try { if (new URL(value).protocol !== "https:") throw new Error(); } catch { return setState({ bad: true, text: "Use a full address that starts with https://" }); }
    try { setState({ bad: false, text: await j.server.save(value.trim()) }); } catch { setState({ bad: true, text: "That address couldn’t be saved. Try again." }); }
  };
  return <details className="f-advanced">
    <summary>Advanced settings <ChevronDown size={14} aria-hidden="true" /></summary>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <label htmlFor={id}>Workspace server URL</label>
      <div><input id={id} value={value} aria-invalid={state?.bad || undefined} aria-describedby={`${id}-help`} onChange={(event) => { setValue(event.target.value); setState(null); }} /><button type="submit" className="b-quiet">Save</button></div>
      <small id={`${id}-help`} role={state ? "status" : undefined}>{state?.text ?? "Leave this alone unless your administrator gave you an address."}</small>
    </form>
  </details>;
}
