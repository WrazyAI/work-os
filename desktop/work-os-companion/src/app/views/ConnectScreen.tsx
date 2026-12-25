import { ExternalLink, LogIn } from "lucide-react";
import workOsMark from "../../assets/work-os-mark.png";

type ConnectScreenProps = {
  apiBase: string;
  setApiBase: (value: string) => void;
  connecting: boolean;
  /** The browser is open and the app is waiting for the deep-link callback. */
  awaiting?: boolean;
  onConnect: () => void;
  onSave: () => Promise<void>;
  /** Why this device was signed out, when it was. */
  notice?: string | null;
};

/** Sign-in for when the first-run scene can't be drawn. It is only a sheet of
 *  paper on purpose: a fallback that needs art or movement can fail the same way
 *  the scene did. The words carry every state. */
export function ConnectScreen({ apiBase, setApiBase, connecting, awaiting = false, onConnect, onSave, notice }: ConnectScreenProps) {
  return <main className="connect-page">
    <section className="connect-sheet">
      <img className="connect-sheet-mark" src={workOsMark} alt="Work OS" />
      <h1>Connect your workspace</h1>
      {notice && <p className="connect-sheet-notice" role="status">{notice}</p>}
      <p>{awaiting
        ? "Your browser is open. Approve this device there, then come back here."
        : "Sign in with your browser, then approve this device."}</p>
      <button type="button" className="connect-sheet-main" disabled={connecting} onClick={onConnect}>
        {awaiting && !connecting ? <ExternalLink size={17} aria-hidden="true" /> : <LogIn size={17} aria-hidden="true" />}
        {connecting ? "Opening browser…" : awaiting ? "Reopen browser" : "Connect workspace"}
      </button>
      {awaiting
        ? !connecting && <p className="connect-sheet-note" role="status">Waiting for approval in your browser.</p>
        : <p className="connect-sheet-note">About a minute.</p>}
      <details>
        <summary>Advanced settings</summary>
        <label htmlFor="workspace-server-url">Workspace server URL</label>
        <div className="connect-sheet-server">
          <input id="workspace-server-url" value={apiBase} onChange={(event) => setApiBase(event.target.value)} placeholder="https://work.example.com" />
          <button type="button" onClick={() => void onSave()}>Save</button>
        </div>
      </details>
    </section>
  </main>;
}
