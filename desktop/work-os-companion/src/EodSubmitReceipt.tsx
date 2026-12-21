import { ArrowLeft, CloudUpload } from "lucide-react";
import { CheckedMoment } from "./CheckedMoment";
import { formatWorkOsLetterDate } from "./dateFormat";
import { EodLetterStamp } from "./EodLetterArt";
import "./styles/eod-letter.css";

/** The receipt after a submit. A queued write has not reached the server, so it
 * never gets the success check or the word "submitted". */
export function EodSubmitReceipt({ queued, date, onAllEods }: { queued: boolean; date: string | null; onAllEods: () => void }) {
  return <section className="eod-letter eod-letter-receipt" role="status">
    <article className="eod-letter-sheet eod-letter-receipt-sheet">
      <header className="eod-letter-head">
        <div className="eod-letter-titleblock">
          <p className="eod-letter-eyebrow">{queued ? "Daily report / Queued on this device" : "Daily report / Sent"}</p>
          <h2 className="eod-letter-date">{date ? formatWorkOsLetterDate(date) : "Report receipt"}</h2>
          <p className="eod-letter-byline"><span>{queued ? "Waiting to send" : "With your manager"}</span></p>
        </div>
        <EodLetterStamp />
      </header>
      <div className="eod-letter-receipt-body">
        {queued
          ? <div className="eod-letter-receipt-queued" aria-hidden="true"><CloudUpload size={34} /></div>
          : <CheckedMoment />}
        <div>
          <strong>{queued ? "EOD queued" : "EOD submitted"}</strong>
          <p>{queued
            ? "Queued on this device — your report will be sent when the connection returns."
            : date ? `Your report for ${formatWorkOsLetterDate(date)} is with your manager.` : "Your report is with your manager. You are done for today."}</p>
        </div>
      </div>
      <nav className="eod-letter-receipt-nav" aria-label="Receipt navigation">
        <button type="button" className="quiet-action" onClick={onAllEods}><ArrowLeft size={14} aria-hidden="true" /> All EODs</button>
      </nav>
    </article>
  </section>;
}
