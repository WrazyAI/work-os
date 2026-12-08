"use client";

import { useState } from "react";
import { payrollDateRange, payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import type { PayrollAuditPage, PayrollAuditRow } from "@/modules/work-os/payroll/contracts";
import Link from "next/link";
import { payrollReviewHref } from "./paths";
import { PayrollDeleteControl, type PayrollDeleteStage } from "./PayrollDeleteControl";

const auditLabels = { queued: "Queued", running: "Running", done: "Analysis ready", failed: "Analysis failed", canceled: "Canceled" } as const;

export function PayrollAuditsTable({ page, filtered = false, onDelete }: {
  page: PayrollAuditPage; filtered?: boolean;
  onDelete?: (audit: PayrollAuditRow) => Promise<void>;
}) {
  const [armed, setArmed] = useState<{ reviewId: string; stage: Exclude<PayrollDeleteStage, 0> } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  function cancel() {
    if (busyId) return;
    setArmed(null);
    setAnnouncement("Delete canceled.");
  }

  async function advance(audit: PayrollAuditRow) {
    if (busyId || !onDelete) return;
    setError(null);
    if (!armed || armed.reviewId !== audit.reviewId) {
      setArmed({ reviewId: audit.reviewId, stage: 1 });
      setAnnouncement("Trash selected. Activate again to choose Delete.");
      return;
    }
    if (armed.stage === 1) {
      setArmed({ reviewId: audit.reviewId, stage: 2 });
      setAnnouncement("Delete armed. Activate again to confirm.");
      return;
    }
    const index = page.items.findIndex((item) => item.reviewId === audit.reviewId);
    setBusyId(audit.reviewId);
    setAnnouncement(`Deleting audit for ${audit.displayName}.`);
    try {
      await onDelete(audit);
      setArmed(null);
      setAnnouncement("Audit deleted. The record stays until retention expires.");
      requestAnimationFrame(() => {
        const triggers = [...document.querySelectorAll<HTMLButtonElement>("[data-payroll-delete-trigger]")];
        const target = triggers[Math.min(index, triggers.length - 1)]
          ?? document.querySelector<HTMLElement>(".payroll-header .primary");
        target?.focus();
      });
    } catch (issue) {
      setError((issue as Error).message || "The audit could not be deleted.");
      setArmed({ reviewId: audit.reviewId, stage: 2 });
      setAnnouncement("The audit could not be deleted.");
    } finally {
      setBusyId(null);
    }
  }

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
                    <div className="payroll-row-actions">
                      <Link href={payrollReviewHref(audit.personId, audit.payDate, audit.reviewId)}>
                        Open audit<span className="sr-only"> for {audit.displayName}, {dates}</span>
                      </Link>
                      {audit.canDelete && onDelete ? <PayrollDeleteControl
                        stage={armed?.reviewId === audit.reviewId ? armed.stage : 0}
                        busy={busyId === audit.reviewId}
                        reviewId={audit.reviewId}
                        label={`${audit.displayName}, ${dates}`}
                        onAdvance={() => void advance(audit)}
                        onCancel={cancel}
                      /> : null}
                    </div>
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
      {error ? <p className="payroll-blocker" role="alert">{error}</p> : null}
      <span className="sr-only" role="status">{announcement}</span>
      <p className="payroll-footnote">Audits are retained for 30 days after the later of their pay date, approval, or first export. Approved hours are a payroll decision inside Work OS.</p>
    </>
  );
}
