import { payrollDateRange, payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import type { PayrollAuditPage } from "@/modules/work-os/payroll/contracts";
import Link from "next/link";
import { payrollReviewHref } from "./paths";

const auditLabels = { queued: "Queued", running: "Running", done: "Analysis ready", failed: "Analysis failed", canceled: "Canceled" } as const;

export function PayrollAuditsTable({ page, filtered = false }: {
  page: PayrollAuditPage; filtered?: boolean;
}) {
  return (
    <>
      <div className="payroll-meta">
        <span>{page.total} {filtered ? "matching" : "retained"} audit{page.total === 1 ? "" : "s"}</span>
        <span>Newest first</span>
        <span>Approved {page.counts.approved ?? 0}</span>
      </div>
      <div className="payroll-panel">
        <table className="payroll-table payroll-audits-table">
          <thead><tr>
            <th>Employee</th><th>Audit period</th><th>Pay date</th><th>Review status</th><th>Analysis</th><th />
          </tr></thead>
          <tbody>
            {page.items.map((audit) => {
              const dates = payrollDateRange(audit.window.from, audit.window.through);
              return (
                <tr key={audit.reviewId}>
                  <td><strong>{audit.displayName}</strong>{audit.active ? null : <small> Inactive</small>}</td>
                  <td>{dates}</td>
                  <td>{payrollFullDate(audit.payDate)}</td>
                  <td>{audit.status.replaceAll("_", " ")}</td>
                  <td>{audit.analysisStatus ? auditLabels[audit.analysisStatus] : "No run status"}{audit.analysisRevision > 0 ? ` · rev ${audit.analysisRevision}` : ""}</td>
                  <td className="actions">
                    <Link href={payrollReviewHref(audit.personId, audit.payDate, audit.reviewId)}>
                      Open audit<span className="sr-only"> for {audit.displayName}, {dates}</span>
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {page.items.length === 0 ? <p className="payroll-empty">{filtered
          ? "No audits match these filters."
          : "No retained audits yet. Start a new audit to create one."}</p> : null}
      </div>
      <p className="payroll-footnote">Audits are retained for 30 days after the later of their pay date, approval, or first export. Approved hours are a payroll decision inside Work OS.</p>
    </>
  );
}
