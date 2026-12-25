import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import {
  concernButtonLabel,
  concernCountLabel,
  concernTone,
} from "@wrazy/work-os-shared/admin-concerns";
import { adminKeys, fetchAdminConcerns } from "./data";
import { formatWorkOsDay } from "../dateFormat";

/** A compact unresolved-concern flag for a record header.
 *
 * The count is a bounded server read for the record in front of the operator:
 * one person across the ledger, or one person on one report day. Zero renders
 * nothing, so a clean record keeps its quiet header. The count is text and the
 * tone is the shared 1-9 watch / 10+ alert decision, never color alone. */
export default function ConcernFlag({
  personId,
  personName,
  date,
  onOpen,
}: {
  personId: string | null | undefined;
  personName?: string | null;
  /** The report's employee-local day for a day-scoped flag. Omit for the
   * person's full unresolved record. */
  date?: string | null;
  onOpen: () => void;
}) {
  // Report dates can arrive as a calendar day or as a serialized instant.
  const concernDate = date && /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : null;
  const filters = useMemo<Record<string, string>>(() => ({
    status: "pending",
    ...(personId ? { personId } : {}),
    ...(concernDate ? { from: concernDate, to: concernDate } : {}),
    limit: "1",
  }), [concernDate, personId]);
  const concerns = useQuery({
    queryKey: adminKeys.concerns(filters),
    queryFn: () => fetchAdminConcerns(filters),
    enabled: Boolean(personId),
    staleTime: 30_000,
  });

  const count = concerns.data?.counts.filtered ?? concerns.data?.concerns.length ?? 0;
  if (!personId || count <= 0) return null;

  const name = personName?.trim() || "this teammate";
  const scope = concernDate ? ` on ${formatWorkOsDay(concernDate)}` : "";
  return (
    <button
      type="button"
      className={`admin-concern-flag is-${concernTone(count)}`}
      aria-label={`Open ${concernCountLabel(count)} for ${name}${scope}`}
      title={`Open ${concernCountLabel(count)} for ${name}${scope}`}
      onClick={onOpen}
    >
      <ShieldAlert size={13} aria-hidden />
      <span>{concernButtonLabel(count)}</span>
    </button>
  );
}
