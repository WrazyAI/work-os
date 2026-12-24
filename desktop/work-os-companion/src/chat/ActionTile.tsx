import { Archive, ArrowRightLeft, CalendarDays, CheckCheck, CircleAlert, FileInput, ListPlus, NotebookPen, Pencil, RotateCcw, Trash2, UserPlus, UserMinus, type LucideIcon } from "lucide-react";
import { cx } from "./cx";

/** One picture per kind of change, shared by every approval in both roles. The
 * keys cover the employee operations and the administrator's actions. */
const ICONS: Record<string, LucideIcon> = {
  record_progress: NotebookPen,
  record_blocker: CircleAlert,
  complete_task: CheckCheck,
  reopen_task: RotateCcw,
  create_task: ListPlus,
  add_task: ListPlus,
  add_subtask: ListPlus,
  archive_task: Archive,
  delete_task: Trash2,
  delete_subtask: Trash2,
  modify_task_status: ArrowRightLeft,
  multi_task_add: ListPlus,
  multi_task_archive: Archive,
  multi_task_delete: Trash2,
  multi_task_log: NotebookPen,
  multi_task_reassign: UserPlus,
  plan_import: FileInput,
  assign_task: UserPlus,
  delegate_task: UserPlus,
  add_contributor: UserPlus,
  remove_contributor: UserMinus,
  "task.create": ListPlus,
  "task.assign": UserPlus,
  "task.complete": CheckCheck,
  "task.reopen": RotateCcw,
  "task.move": ArrowRightLeft,
  "task.archive": Archive,
  "task.delete": Trash2,
};

export function ActionTile({ kind, dated = false, danger = false }: { kind: string; dated?: boolean; danger?: boolean }) {
  const Icon = ICONS[kind] ?? (dated ? CalendarDays : Pencil);
  return <span className={cx("action-tile", danger && "is-danger")} aria-hidden="true"><Icon size={18} strokeWidth={1.9} /></span>;
}
