import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Camera, ChevronLeft, ChevronRight, ExternalLink, Flag, Lock } from "lucide-react";
import { ScreenshotImage } from "../ScreenshotGallery";
import { useNotifications } from "../NotificationFlyouts";
import { formatWorkOsFullDate, formatWorkOsTime } from "../dateFormat";
import { relativeTime, requestScreenshotAccess, statusLabel } from "./data";
import { ExitMotion } from "./ExitMotion";
import { EvidenceGlyph, EvidenceWho } from "./EvidenceParts";
import { AdminButton, Drawer, Notice, TextField } from "./ui";
import {
  evidenceActor,
  evidenceAssignee,
  evidenceAttribution,
  evidenceAutomation,
  evidenceContentLabel,
  evidenceDate,
  evidenceDuration,
  evidenceLink,
  evidencePerson,
  evidenceScreenshot,
  evidenceSourceLabel,
  evidenceStatus,
  evidenceWhoNote,
  screenshotState,
  UNTITLED,
} from "./evidenceModel";
import type { EvidenceRow } from "./types";

type GhlDetails = NonNullable<EvidenceRow["ghl"]>;

function sameInstant(left: string | null | undefined, right: string | null | undefined) {
  if (!left || !right) return !left && !right;
  return new Date(left).getTime() === new Date(right).getTime();
}

function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return <dl className="dk-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

/** The complete record behind a filed item: everything the provider sent, who
 * it is credited to and why, and the one audited way to a restricted frame. */
export default function EvidenceDetailDrawer({ row, role, viewerPersonId = "", onClose, onPrev, onNext }: {
  row: EvidenceRow | null;
  role?: string | null;
  viewerPersonId?: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { top.current?.closest(".admin-drawer-body")?.scrollTo?.(0, 0); }, [row?.id]);

  const status = row ? evidenceStatus(row) : null;
  const disputed = row?.event?.correction_status === "disputed";
  const occurred = row ? row.recorded_at ?? row.created_at : null;
  const person = row ? evidencePerson(row) : null;
  const personHeading = person ? (person.tone === "context" ? `Assigned to ${person.name}` : person.name) : "Unmapped person";
  const metadata = row?.event?.metadata as { ghl?: GhlDetails } | undefined;
  const ghl = row?.source === "ghl" ? row.ghl ?? metadata?.ghl ?? null : null;
  const deal = !!ghl && (!!ghl.pipelineName || !!ghl.stageName || ghl.value != null || ghl.forecastProbability != null || !!ghl.forecastExpectedCloseDate);
  const link = row ? evidenceLink(row.url) : null;
  const eventId = row ? row.ghl?.eventId ?? row.id : "";

  const provider: Array<[string, ReactNode]> = row ? [
    ["Outcome", status!.label],
    ["Occurred", `${formatWorkOsFullDate(occurred)} · ${formatWorkOsTime(occurred)}`],
    ["Mirrored", sameInstant(occurred, row.created_at) ? "Same as occurred" : `${formatWorkOsFullDate(row.created_at)} · ${formatWorkOsTime(row.created_at)}`],
    ["Class", statusLabel(row.event?.evidence_class ?? "—")],
    ["Content", evidenceContentLabel(row)],
  ] : [];
  const duration = row ? evidenceDuration(row) : null;
  if (duration) provider.splice(1, 0, ["Duration", duration]);
  if (row?.task) provider.push(["Task", row.task.title]);

  return (
    <Drawer
      open={!!row}
      onClose={onClose}
      lead={row ? <EvidenceGlyph row={row} size={20} /> : undefined}
      title={row ? row.title || UNTITLED : "Evidence"}
      subtitle={row ? `${evidenceSourceLabel(row.source)} · ${personHeading} · ${formatWorkOsFullDate(evidenceDate(row))}` : undefined}
      actions={onPrev || onNext ? <>
        <button type="button" className="icon" aria-label="Previous record" disabled={!onPrev} onClick={onPrev}><ChevronLeft size={18} aria-hidden /></button>
        <button type="button" className="icon" aria-label="Next record" disabled={!onNext} onClick={onNext}><ChevronRight size={18} aria-hidden /></button>
      </> : undefined}
      width={560}
      backdropClassName="dk-panel cf-panel"
    >
      {row ? (
        <div className="cf-detail" ref={top}>
          <p className="cf-summary">{row.summary || "No summary was recorded for this item."}</p>
          {disputed ? <Notice tone="warn"><Flag size={14} aria-hidden /> This record is disputed. The provider event is kept as it arrived.</Notice> : null}

          {deal && ghl ? (
            <section className="dk-section">
              <h3>Deal</h3>
              <Facts rows={[
                ["Pipeline", ghl.pipelineName ?? "—"],
                ["Stage", ghl.stageName ?? "—"],
                ["Value", ghl.value != null ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(ghl.value)) : "—"],
                ["Forecast", ghl.forecastProbability != null ? `${ghl.forecastProbability}%` : "—"],
                ["Expected close", ghl.forecastExpectedCloseDate ?? "—"],
                ...(ghl.lostReasonId ? [["Lost reason", ghl.lostReasonId] as [string, ReactNode]] : []),
              ]} />
              <p className="admin-quiet">Ownership and deal state are context; they do not establish which employee changed the record.</p>
            </section>
          ) : null}

          <section className="dk-section">
            <h3>Attribution</h3>
            <EvidenceWho row={row} role={role} />
            <Facts rows={[
              ["Actor", evidenceActor(row)],
              ["Assigned to", evidenceAssignee(row) ?? "—"],
              ["Automation", evidenceAutomation(row) ? "Yes" : "No"],
              ["Basis", evidenceAttribution(row)],
            ]} />
            <p className="admin-quiet">{evidenceWhoNote(row)}</p>
          </section>

          <section className="dk-section">
            <h3>Provider record</h3>
            <Facts rows={provider} />
            <p className="admin-quiet">Occurred is the provider’s own time. Mirrored is when the event was copied into Work OS.</p>
          </section>

          <ScreenshotFrame key={row.id} row={row} viewerPersonId={viewerPersonId} />

          <section className="dk-section">
            <h3>Provenance</h3>
            <Facts rows={[
              ["Correction", statusLabel(row.event?.correction_status ?? "none")],
              ["Recorded", relativeTime(row.created_at)],
              ...(link ? [["Artifact", <a key="link" href={link} target="_blank" rel="noreferrer">Open the artifact <ExternalLink size={13} aria-hidden /></a>] as [string, ReactNode]] : []),
            ]} />
            <div className="cf-receipt"><i aria-hidden /><small><span className="sr-only">Event id </span>{eventId}</small></div>
          </section>
        </div>
      ) : null}
      <ExitMotion layer=".admin-drawer-backdrop" duration={160} />
    </Drawer>
  );
}

/** Mounted fresh for every record, so a reason, a frame or an error can never
 * carry over to the next one. Nothing is fetched until it is asked for. */
function ScreenshotFrame({ row, viewerPersonId }: { row: EvidenceRow; viewerPersonId: string }) {
  const notifications = useNotifications();
  const [reason, setReason] = useState("");
  const [showOwn, setShowOwn] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const access = useMutation({
    mutationFn: (input: { summaryId: string; reason: string }) => requestScreenshotAccess(input.summaryId, input.reason),
    onSuccess: () => { if (mounted.current) notifications.success("The retained frame is ready; this view was recorded with your reason.", "Screenshot access prepared"); },
  });

  const shot = evidenceScreenshot(row);
  const state = screenshotState(row, viewerPersonId);
  if (!shot || state === "none") return null;
  return (
    <section className="dk-section">
      <h3><Lock size={14} aria-hidden /> Screenshot frame</h3>
      <Facts rows={[
        ["Processing", statusLabel(shot.processing_status)],
        ["Confidence", shot.confidence != null ? `${Math.round(shot.confidence * 100)}%` : "—"],
      ]} />
      {shot.summary ? <p className="cf-frame-summary">{shot.summary}</p> : null}
      {state === "deleted" ? (
        <Notice tone="warn">This frame was flagged as sensitive and the image was deleted; the summary stays on the record.</Notice>
      ) : state === "own" ? <>
        <p className="admin-quiet">Your own retained frame. Each preview is recorded in the screenshot access log.</p>
        {showOwn
          ? <ScreenshotImage summaryId={shot.id} size="preview" alt="Your retained Worktivity frame for this evidence item" className="cf-shot" unavailableLabel="This frame is no longer available" />
          : <AdminButton icon={Camera} onClick={() => setShowOwn(true)}>View frame</AdminButton>}
      </> : state === "reviewable" ? <>
        <p className="admin-quiet">Raw frames stay limited to flagged or disputed review. Every view is recorded with the reason you give.</p>
        <form className="cf-reason" onSubmit={(event) => { event.preventDefault(); if (reason.trim() && !access.isPending) access.mutate({ summaryId: shot.id, reason: reason.trim() }); }}>
          <TextField label="Reason" value={reason} onChange={setReason} ariaLabel="Reason for viewing this retained screenshot" placeholder="Why this frame is being reviewed" />
          <AdminButton type="submit" icon={Camera} disabled={!reason.trim() || access.isPending}>{access.isPending ? "Preparing…" : "View frame"}</AdminButton>
        </form>
        {access.error ? <Notice tone="err">{(access.error as Error).message}</Notice> : null}
        {access.data ? <img className="cf-shot" src={access.data.url} alt="Retained screenshot frame for this evidence item" /> : null}
      </> : (
        <Notice tone="info">Raw frames stay behind the flagged/disputed review rule. This item is not disputed, so only its summary is shown.</Notice>
      )}
    </section>
  );
}
