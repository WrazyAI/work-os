import { useLayoutEffect, useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight, Files, Mail } from "lucide-react";
import { formatWorkOsFullDate } from "../dateFormat";
import { PersonPrint } from "./DispatchArt";
import { buildCoverageRows, coverageCell, coverageLevel, evidenceRangeLabel, evidenceShortDate, UNATTRIBUTED } from "./evidenceModel";
import type { EvidenceSummary } from "./types";

const LEVELS = ["None", "1–9", "10–49", "50–99", "100+"];

/** The record as a person-by-day sheet. Every cell carries its number, so the
 * ink only repeats what is written. */
export default function EvidenceCoverageView({ summary, people, dates, today, limited, onShift, onOpen }: {
  summary?: EvidenceSummary;
  people: Array<{ id: string; display_name: string }>;
  dates: string[];
  today: string;
  /** The chosen range is longer than the sheet can hold. */
  limited: boolean;
  onShift: (direction: -1 | 1) => void;
  onOpen: (cell: { personId: string | null; name: string; date: string }) => void;
}) {
  const rows = useMemo(() => buildCoverageRows(summary, people, dates), [summary, people, dates]);
  const first = dates[0] ?? today;
  const last = dates[dates.length - 1] ?? today;
  const dayTotals = useMemo(() => new Map(dates.map((date) => [date, rows.reduce((sum, row) => sum + coverageCell(row, date).count, 0)])), [rows, dates]);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const scroll = useRef<HTMLDivElement>(null);
  // The newest day is the one people come for, so a long sheet opens on it.
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth; }, [dates]);
  const plus = summary?.capped ? "+" : "";
  return (
    <section className="cf-sheet" aria-label="Evidence coverage">
      <header className="cf-sheet-head">
        <div>
          <h2>Records by day</h2>
          <p>Every kind is counted. Choose a number to read that day’s records.</p>
        </div>
        <div className="cf-shift">
          <button type="button" aria-label="Earlier days" onClick={() => onShift(-1)}><ChevronLeft size={17} aria-hidden /></button>
          <span role="status">{evidenceRangeLabel(first, last, today)}</span>
          <button type="button" aria-label="Later days" disabled={last >= today} onClick={() => onShift(1)}><ChevronRight size={17} aria-hidden /></button>
        </div>
      </header>
      {limited ? <p className="cf-partial">The sheet holds {dates.length} days, so it shows the latest part of your range.</p> : null}
      {summary?.capped ? <p className="cf-partial">Counts stop at 20,000 records. Choose fewer days for exact totals.</p> : null}
      <div className="cf-scroll" ref={scroll} tabIndex={0} role="region" aria-label="Coverage by employee and day">
        <table>
          <thead>
            <tr>
              <th scope="col">Employee</th>
              {dates.map((date, index) => <th scope="col" key={date} aria-label={formatWorkOsFullDate(date)}><span>{new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}</span>{!index || date.endsWith("-01") ? evidenceShortDate(date) : Number(date.slice(8))}</th>)}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row"><span className="cf-sheet-who">
                  {row.personId ? <PersonPrint personId={row.personId} name={row.name} /> : <span className="cf-face is-files"><Files size={15} aria-hidden /></span>}
                  <span title={row.name}>{row.name}</span>
                </span></th>
                {dates.map((date) => {
                  const cell = coverageCell(row, date);
                  if (!cell.count) return <td key={date}><span className="cf-cell" data-level="0"><span aria-hidden>–</span><span className="sr-only">No records</span></span></td>;
                  const words = `${cell.count.toLocaleString("en-US")} ${cell.count === 1 ? "record" : "records"}${cell.emails ? `, ${cell.emails} ${cell.emails === 1 ? "email" : "emails"}` : ""}`;
                  return <td key={date}>
                    <button type="button" className="cf-cell" data-cell={`${row.personId ?? UNATTRIBUTED}:${date}`} data-level={coverageLevel(cell.count)} title={`${row.name} · ${evidenceShortDate(date)} · ${words}`} aria-label={`${row.name}, ${formatWorkOsFullDate(date)}, ${words}`} onClick={() => onOpen({ personId: row.personId, name: row.name, date })}>
                      {cell.count.toLocaleString("en-US")}{cell.emails ? <Mail size={10} aria-hidden /> : null}
                    </button>
                  </td>;
                })}
                <td className="cf-sheet-total">{row.total.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Everyone</th>
              {dates.map((date) => <td key={date}>{dayTotals.get(date)?.toLocaleString("en-US")}</td>)}
              <td>{total.toLocaleString("en-US")}{plus}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="cf-legend">
        {LEVELS.map((label, level) => <span key={label}><i className="cf-cell" data-level={level} aria-hidden />{label}</span>)}
        <span><Mail size={12} aria-hidden /> Includes email</span>
      </p>
    </section>
  );
}
