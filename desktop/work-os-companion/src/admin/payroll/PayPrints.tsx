import { useId, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Moon, Sun, Clock3 } from "lucide-react";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { Portrait, papers } from "../PaperAdminArt";
import { formatMinutes as time } from "../data";
import { employees, periodText, total, type Audit } from "./ledgerSamples";
import "./pay-prints.css";

const styles = ["Register", "Timecard", "Folio"] as const;
type Style = (typeof styles)[number];
export function payStyle() {
  if (typeof window === "undefined") return;
  const edition = new URLSearchParams(location.search).get("edition");
  return styles.find((s) => s.toLowerCase() === edition);
}
export function PaySwitch({ style, change }: { style: Style; change: (s: Style) => void }) {
  const [dark, setDark] = useState(() => new URLSearchParams(location.search).get("theme") === "dark");
  function switchTo(s: Style, night: boolean) {
    const url = new URL(location.href);
    url.searchParams.set("edition", s.toLowerCase());
    url.searchParams.set("theme", night ? "dark" : "light");
    history.replaceState(history.state, "", url);
    document.documentElement.dataset.theme = night ? "dark" : "light";
    setDark(night);
    change(s);
  }
  return (
    <div className="pp-switch">
      <div role="group" aria-label="Payroll prototypes">
        {styles.map((s) => (
          <button key={s} aria-pressed={s === style} onClick={() => switchTo(s, dark)}>
            {s}
          </button>
        ))}
      </div>
      <button aria-label="Dark theme" aria-pressed={dark} onClick={() => switchTo(style, !dark)}>
        {dark ? <Sun size={17} /> : <Moon size={17} />}
      </button>
    </div>
  );
}
export function EmployeePrint({ row }: { row: Audit }) {
  const i = employees.findIndex((e) => e[0] === row.name);
  return (
    <span className="pp-face" style={{ background: papers[i] }}>
      <Portrait index={i} />
    </span>
  );
}

function Machine() {
  const hatch = useId();
  return (
    <svg className="pp-machine" viewBox="0 0 290 180" aria-hidden="true">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M0 0V4" stroke="#191b15" strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse cx="146" cy="158" rx="128" ry="14" fill={`url(#${hatch})`} />
      <g stroke="#191b15" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M63 132 89 60Q92 51 103 51H203L228 71 242 133V146Q242 154 234 154H75Q63 154 63 145Z"
          fill="#191b15"
        />
        <path
          d="M63 132 89 60Q92 51 103 51H193Q201 51 204 61L221 134V147Q221 154 212 154H74Q63 154 63 145Z"
          fill="#314bdf"
        />
        <path d="M64 132 83 87H211L221 132Q222 140 213 140H73Q62 140 64 132Z" fill="#fffdf4" />
        <path d="M103 67H188" strokeWidth="6" />
        <path
          d="M112 66Q115 33 96 12L106 16 114 10 124 14 133 8 142 13 152 8 163 12 172 7Q190 24 179 66Z"
          fill="#fffdf4"
        />
        <path d="M124 28H141M154 28H165M128 38H150M157 38H166M128 51H166" />
        {[0, 1, 2].map((y) =>
          [0, 1, 2, 3, 4].map((x) => (
            <rect
              key={x + "-" + y}
              x={93 + x * 20 - y * 3}
              y={93 + y * 15}
              width={13 + y}
              height="8"
              rx="2"
              fill={x === 4 ? "#ff7142" : y === 2 ? "#191b15" : "#fffdf4"}
            />
          )),
        )}
        <g transform="rotate(-14 53 123)">
          <rect x="20" y="78" width="61" height="76" rx="7" fill="#ff7748" />
          <circle cx="51" cy="112" r="24" fill="#fffef5" />
          <path d="M51 95V112L63 119" strokeWidth="4" />
          <path d="M35 144H66" />
        </g>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${i === 2 ? 4 : 0} ${-i * 10})`}>
            <path d="M212 145V154C212 164 265 164 265 154V145" fill="#ff8140" />
            <ellipse cx="238.5" cy="145" rx="26.5" ry="7" fill="#ffe282" />
          </g>
        ))}
        <path d="M238 32V65M222 49H254M227 38L249 60M227 60L249 38M51 32V53M41 42H61" />
      </g>
    </svg>
  );
}
export function PaySummary({
  rows,
  status,
  change,
  folio,
}: {
  rows: Audit[];
  status: string;
  change: (s: string) => void;
  folio: boolean;
}) {
  const count = (s: string) => rows.filter((r) => !s || r.status === s).length;
  const approved = rows.reduce((v, r) => v + total(r.days, "approved"), 0);
  return (
    <>
      {!folio && (
        <div className="pp-register">
          <div>
            <b>Approved hours</b>
            <strong>{time(approved)}</strong>
            <span>
              {count("Approved")} of {rows.length} audits approved
            </span>
          </div>
          <Machine />
          <div className="pp-stub">
            <b>Needs review</b>
            <strong>{count("Needs review")}</strong>
            <button onClick={() => change(status === "Needs review" ? "" : "Needs review")}>
              {status === "Needs review" ? "Show all" : "Review audits"} <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      )}
      <div className="pp-tabs" role="group" aria-label="Filter audits by status">
        {["", "Needs review", "Ready", "Approved", "Analyzing", "Failed"].map((s) => (
          <button key={s} aria-pressed={s === status} onClick={() => change(s)}>
            {s || "All"} <span>{count(s)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function Timecard({
  row,
  open,
  step,
  rows,
}: {
  row: Audit;
  open: () => void;
  step: (id: string) => void;
  rows: Audit[];
}) {
  const [indexDay, setDay] = useState(0);
  const day = Math.min(indexDay, row.days.length - 1);
  const index = rows.indexOf(row),
    days = row.days;
  const peak = Math.max(...days.map((d) => d.minutes.recorded));
  return (
    <article className="pp-ticket" tabIndex={-1}>
      <div className="pp-pass">
        <div>
          <span>
            <Clock3 size={16} /> {row.status}
          </span>
          <h2>{row.name}</h2>
          <p>{periodText(row)}</p>
        </div>
        <EmployeePrint row={row} />
      </div>
      <div className="pp-walk">
        <b>Pay date · {payrollFullDate(row.payDate)}</b>
        <button disabled={!index} aria-label="Previous audit" onClick={() => step(rows[index - 1].id)}>
          <ChevronLeft size={16} />
        </button>
        {index + 1} / {rows.length}
        <button
          disabled={index === rows.length - 1}
          aria-label="Next audit"
          onClick={() => step(rows[index + 1].id)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      {days.length ? (
        <>
          <div className="pp-total">
            <div>
              <small>{row.status === "Approved" ? "Approved" : "Estimated"} payable</small>
              <strong>{time(total(days, "recommended"))}</strong>
            </div>
            <div>
              <small>Recorded</small>
              <b>{time(total(days, "recorded"))}</b>
            </div>
          </div>
          <div className="pp-bars" role="group" aria-label="Daily payable hours">
            {days.map((d, i) => (
              <button
                key={d.date}
                aria-pressed={i === day}
                onClick={() => setDay(i)}
                aria-label={payrollFullDate(d.date) + ", " + time(d.minutes.recommended) + " payable"}
              >
                <i style={{ height: (d.minutes.recommended / peak) * 100 + "%" }} />
                {Number(d.date.slice(-2))}
              </button>
            ))}
          </div>
          <p className="pp-readout" aria-live="polite">
            {payrollFullDate(days[day].date)} <b>{time(days[day].minutes.recommended)} payable</b>
          </p>
        </>
      ) : (
        <p className="pp-unavailable">
          {row.status === "Failed" ? "Analysis failed." : "Analysis in progress."} No hours published.
        </p>
      )}
      <button className="pl-primary" onClick={open}>
        Open audit <ArrowUpRight size={16} />
      </button>
    </article>
  );
}
