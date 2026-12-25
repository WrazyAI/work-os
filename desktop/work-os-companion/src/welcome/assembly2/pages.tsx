import { useRef } from "react";
import "./assembly2.css";
import { AdvancedConnection, ConnectActions, SignInSteps, useStepFocus } from "../fields";
import { FAILURE_COPY, firstName, type Journey } from "../setup";

/** Signing in, whatever state it is in. */
export function Start({ j }: { j: Journey }) {
  const { phase, failure } = j.auth, waiting = phase === "waiting" || phase === "finishing", who = firstName(j.form.name);
  const copy = phase === "failed" ? FAILURE_COPY[failure!]
    : phase === "connected" ? { title: `All here${who ? `, ${who}` : ""}.`, body: "This computer is connected. Your parts are on the table." }
    : waiting ? { title: "Fetching your parts.", body: "Sign in and approve this computer in your browser." }
    : j.notice ? { title: "Came loose.", body: j.notice }
    : j.known ? { title: "Welcome back.", body: "Connect this computer to your workspace to pick up where you left off." }
    : { title: "", body: "Your workday is still a drawing. Connect your workspace, and Otto will help you build it in four parts. Most of them arrive filled in." };
  return <main className="a2-start">
    <h1 data-step-heading tabIndex={-1} key={copy.title}>{copy.title || <>Some <em>assembly</em> required.</>}</h1>
    <p role={phase === "idle" ? undefined : "status"}>{copy.body}</p>
    {waiting && <SignInSteps j={j} />}
    <ConnectActions j={j} />
    {(phase === "idle" || phase === "failed") && <AdvancedConnection j={j} />}
  </main>;
}

/** Setup is finished, and this opens what it was for. */
export function Built({ j, open, asked, away = false }: { j: Journey; open: () => void; asked: boolean; away?: boolean }) {
  return <main className="a2-built" inert={away} data-away={away || undefined}>
    <h1 data-step-heading tabIndex={-1}>That’s your day, built.</h1>
    <div role="status"><b>{j.attendance.title}</b><p>{j.attendance.body}</p></div>
    {j.submitError && <p role="alert">{j.submitError}</p>}
    <button type="button" className="b-main" disabled={j.entering || asked} onClick={open}>{(j.entering || asked) && <i className="f-busy" aria-hidden="true" />}{j.entering || asked ? "Opening your workspace" : "Open My Day"}</button>
  </main>;
}

/** A page that can't be shown at all. What was saved is with the account.
 *  `leave` is there when nothing in this setup has to be done. */
export function Stopped({ signedIn, again, leave, signOut }: { signedIn: boolean; again: () => void; leave?: () => void; signOut: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useStepFocus({ step: "stopped", problem: null }, root, true);
  return <div className="wl"><div className="a2 wl-base is-still" ref={root} data-level="0"><main className="a2-start">
    <h1 data-step-heading tabIndex={-1}>Setup stopped.</h1>
    <p role="alert">{leave ? "What you saved is safe. Try again, or do this later in Settings." : signedIn ? "Your saved answers are safe. Try again to carry on from there." : "Nothing was connected. Try again to sign in."}</p>
    <div className="f-actions"><button type="button" className="b-main" onClick={again}>Try again</button>{leave && <button type="button" className="b-quiet" onClick={leave}>Go to Overview</button>}{signedIn && <button type="button" className="b-quiet" onClick={signOut}>Sign out</button>}</div>
  </main></div></div>;
}
