import { useEffect, useRef, type ReactNode } from "react";
import { TrailCards } from "./PaperTrail";
import "./entries/stopScreen.css";

/** The one full-window surface for "Work OS can't go on by itself": what
 * happened and the way out. A crash shows the opening screen's three cards,
 * knocked over; a diagnosis passes `report` and shows its findings instead. It
 * depends on nothing the app loads later, because the app may be what broke. */
export function StopScreen({ title, note, actions, hint, report, children }: {
  title: string;
  note: string;
  actions: ReactNode;
  /** What the actions replace or keep. Announced when it changes. */
  hint?: string;
  /** What was checked. Replaces the cards and sets the page to the left. */
  report?: ReactNode;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement | null>(null);
  // The focused control is gone with the screen that held it. The heading takes
  // focus rather than a button, so a key already on its way presses nothing.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return <main className="stop-screen">
    <div className={report ? "stop-content stop-diagnosis" : "stop-content"}>
      {!report && <div className="stop-cards"><TrailCards deck="launch" /></div>}
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <p className="stop-note">{note}</p>
      {report}
      <div className="stop-actions">{actions}</div>
      {hint && <p className="stop-hint" role="status">{hint}</p>}
      {children}
    </div>
  </main>;
}
