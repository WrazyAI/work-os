import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { formatWorkOsFullDate, shiftWorkOsDate } from "../dateFormat";
import { adminKeys, fetchAdminConcerns, todayIso } from "./data";
import type { ReviewConcernScope } from "./types";
import "./review-concerns.css";

export function ReviewConcernsButton({ scope, onOpen }: {
  scope: ReviewConcernScope;
  onOpen: (scope: ReviewConcernScope) => void;
}) {
  const date = shiftWorkOsDate(scope.date);
  const filters = { status: "pending", personId: scope.personId, from: date, to: date, limit: "1" };
  const concerns = useQuery({
    queryKey: adminKeys.concerns(filters),
    queryFn: () => fetchAdminConcerns(filters),
    enabled: Boolean(scope.personId && date),
    staleTime: 30_000,
  });
  const count = concerns.data?.counts.filtered ?? 0;
  // A failed refresh keeps the last usable count; only an initial load with
  // no data or a confirmed zero hides the shortcut.
  if (!scope.personId || !date || !concerns.data || !count) return null;

  const label = date === todayIso() ? "Unresolved concerns today" : "Unresolved concerns";
  return <button type="button" className="review-concerns-button" onClick={() => onOpen({ ...scope, date })}
    title={`${count} unresolved ${count === 1 ? "concern" : "concerns"} for ${scope.personName} on ${formatWorkOsFullDate(date)}`}>
    <ShieldAlert size={15} aria-hidden />
    <span>{label}</span>
    <span className="review-concerns-count">{count}</span>
  </button>;
}
