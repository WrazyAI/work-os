/** A printed tally for subtask progress in Tasks rows.
 *
 * Up to eight subtasks each get one printed tick, so the row states exactly
 * which part of the list is done without a circular dashboard gauge. Larger
 * lists keep a continuous proportion bar instead of shrinking ticks past
 * legibility. The numeric fraction stays visible beside it and the whole mark
 * keeps one accessible name. */
export function PaperSubtaskTally({ completed, total, label = "subtasks" }: {
  completed: number;
  total: number;
  label?: string;
}) {
  const safeTotal = Math.max(0, Math.trunc(total) || 0);
  const safeCompleted = Math.min(safeTotal, Math.max(0, Math.trunc(completed) || 0));
  if (safeTotal <= 0) return null;
  const percentage = Math.round((safeCompleted / safeTotal) * 100);
  const discrete = safeTotal <= 8;
  return <span className="paper-tally" role="img" aria-label={`${safeCompleted} of ${safeTotal} ${label}, ${percentage}%`}>
    {discrete
      ? <span className="paper-tally-ticks" aria-hidden="true">
        {Array.from({ length: safeTotal }, (_, index) => <i key={index} className={index < safeCompleted ? "is-on" : ""} />)}
      </span>
      : <span className="paper-tally-track" aria-hidden="true"><i style={{ width: `${percentage}%` }} /></span>}
    <b aria-hidden="true">{safeCompleted}/{safeTotal}</b>
  </span>;
}
