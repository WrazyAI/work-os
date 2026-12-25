import { RotateCw } from "lucide-react";
import workOsMark from "../../assets/work-os-mark.png";

/** Shown if setup can't load. There is one setup, so this only offers another
 *  try or a way out, on the same sheet of paper as the connect screen. */
export function SetupUnavailable({ onRetry, onLogout }: { onRetry: () => void; onLogout: () => void }) {
  return <main className="connect-page">
    <section className="connect-sheet" role="alert">
      <img className="connect-sheet-mark" src={workOsMark} alt="Work OS" />
      <h1>Setup didn’t load</h1>
      <p>Any answers you already saved are safe. Try again to carry on from there.</p>
      <button type="button" className="connect-sheet-main" onClick={onRetry}><RotateCw size={17} aria-hidden="true" /> Try again</button>
      <button type="button" className="connect-sheet-other" onClick={onLogout}>Sign out</button>
    </section>
  </main>;
}
