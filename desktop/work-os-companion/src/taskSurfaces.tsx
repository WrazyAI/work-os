import { WaitElapsed, WaitNoteLine } from "./EodWait";
import type { ProgressMeter, WaitNote } from "./eodLoadingProgress";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FadeArc, Skeleton, TaskDetailSkeleton } from "./LoadingUi";
import { createPortal } from "react-dom";
import { Archive, AlertCircle, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CirclePause, ListChecks, MoreHorizontal, MoveRight, Pencil, Plus, RotateCcw, Search, Target, Trash2, UserRound, Video, X } from "lucide-react";
import { computeMenuPlacement } from "./menuPlacement";
import { PaperDatePicker } from "./PaperDatePicker";
import { renderViewportSurface } from "./viewportSurface";
import { stripPlaceholderBottleneck } from "./interpretation";
import EodReportDocument from "./EodReportDocument";
import { TaskEvidenceList } from "./CompletionEvidence";
import type { EvidenceLoader } from "./EvidencePreview";
import { formatWorkOsDate, formatWorkOsDateTime } from "./dateFormat";
import { safeTaskText, taskKind, type TaskRow } from "./taskWorkspace";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import { ProgressRing } from "./ProgressRing";
import { Otto } from "./Otto";
import { SelectionAnnotator, type SelectionRect } from "./SelectionAnnotator";
import { isAnnotationCommentValid, sanitizeComment } from "./planningAnnotations";
import { EodScreenshotPanel } from "./ScreenshotGallery";
import type { PreviewResolver } from "./ScreenshotImage";
import { EOD_SHIFT_OPEN_LINK_LABEL, EOD_SHIFT_OPEN_REBUILD_PREFIX, EOD_SHIFT_OPEN_SUFFIX } from "@wrazy/work-os-shared/shift-gate";
import type { EodScreenshotGallery, EodScreenshotHour } from "./types";
import { PersonMark } from "@wrazy/work-os-shared/ui/Portrait";
import { displayTaskState, taskActionItems, taskCheckboxA11y, taskStatusLabel, taskStatusOptions } from "./taskActions";
import type { TaskCapabilities } from "@wrazy/work-os-shared/task-permissions";

/** Keeps a status label aligned with its checked peer when it has no mark. */
const MenuMark = () => <span className="menu-item-mark" aria-hidden="true" />;

/** `children` are a surface's own actions. They sit before Archive and Delete,
 *  so the destructive item always ends the menu. */
export function TaskActionMenuItems({ task, currentDate, busy, children, onStatus, onComplete, onEdit, onAssign, onArchive, onDelete, onClose }: {
  task: TaskRow; currentDate: string; busy: boolean; children?: ReactNode;
  onStatus: (status: "pending" | "in_progress") => void;
  onComplete: (completed: boolean) => void;
  onEdit: () => void; onAssign?: () => void; onArchive: () => void; onDelete: () => void; onClose: () => void;
}) {
  const actions = taskActionItems(task, currentDate);
  const choose = (action: () => void) => { onClose(); action(); };
  const statusOptions = taskStatusOptions(task, currentDate);
  // An overdue task keeps its status control, disabled with the due-date note.
  // Otherwise an actor who may not change status gets no dead control at all.
  const showStatus = statusOptions.some((option) => !option.disabled || option.note);
  if (!showStatus && !actions.length) return <>{children}</>;
  return <>
    {showStatus && statusOptions.map((option) => <button key={option.value} role="menuitem" disabled={busy || option.disabled} onClick={() => choose(() => onStatus(option.value))}>{option.active ? <Check size={14} aria-hidden="true" /> : <MenuMark />}{option.label}{option.note && <small>{option.note}</small>}</button>)}
    {actions.includes("complete") && <button role="menuitem" disabled={busy} onClick={() => choose(() => onComplete(true))}><CheckCircle2 size={14} /> Mark task done</button>}
    {actions.includes("reopen") && <button role="menuitem" disabled={busy} onClick={() => choose(() => onComplete(false))}><RotateCcw size={14} /> Reopen task</button>}
    {actions.includes("edit") && <button role="menuitem" disabled={busy} onClick={() => choose(onEdit)}><Pencil size={14} /> Edit task</button>}
    {actions.includes("assign") && onAssign && <button role="menuitem" disabled={busy} onClick={() => choose(onAssign)}><UserRound size={14} /> Assign</button>}
    {children}
    {actions.includes("archive") && <button role="menuitem" disabled={busy} onClick={() => choose(onArchive)}><Archive size={14} /> Archive <small>reversible</small></button>}
    {actions.includes("delete") && <button className="danger" role="menuitem" disabled={busy} onClick={() => choose(onDelete)}><Trash2 size={14} /> Delete permanently</button>}
  </>;
}

const sentence = (value: string) => value.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase());
const formatLoomLength = (seconds: number | null | undefined) => {
  if (!Number.isFinite(seconds) || (seconds as number) <= 0) return "";
  const total = Math.round(seconds as number);
  return ` · ${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

export function useAnchoredMenu(open: boolean, prefer: "right" | "left" = "right") {
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<CSSProperties>({});
  useEffect(() => {
    if (!open) return;
    let frames = 0;
    let observer: ResizeObserver | undefined;
    const compute = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu || !menu.isConnected) return;
      const box = trigger.getBoundingClientRect();
      const placement = computeMenuPlacement({
        trigger: { top: box.top, bottom: box.bottom, left: box.left, right: box.right },
        menu: { width: menu.offsetWidth, height: menu.offsetHeight },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        prefer,
      });
      setStyle({
        position: "fixed",
        top: placement.top,
        left: placement.left,
        transformOrigin: `${placement.placement === "up" ? "bottom" : "top"} ${placement.align}`,
      });
    };
    // Recompute across the first several frames and on any size change: web
    // fonts, image loads, and entry animations all shift the measured boxes
    // after the first paint, and a stale placement strands the menu.
    const tick = () => { compute(); frames += 1; if (frames < 10) frame = window.requestAnimationFrame(tick); };
    let frame = window.requestAnimationFrame(tick);
    const settle = () => { frames = 0; frame = window.requestAnimationFrame(tick); };
    if (typeof ResizeObserver === "function" && menuRef.current) {
      observer = new ResizeObserver(settle);
      observer.observe(menuRef.current);
    }
    document.fonts?.ready.then(settle).catch(() => undefined);
    window.addEventListener("resize", compute);
    window.addEventListener("scroll", compute, true);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", compute);
      window.removeEventListener("scroll", compute, true);
    };
  }, [open, prefer]);
  return { triggerRef, menuRef, style };
}

type MenuElementRef = { current: HTMLElement | null };

/**
 * Owns the interaction contract for a detached menu: clicks in any related
 * trigger/menu stay inside the interaction, Escape closes it, the first item
 * receives focus, and focus returns to the trigger afterwards. Keeping this
 * beside the portal placement hook prevents each surface from inventing a
 * slightly different outside-click boundary.
 */
function usePortalMenuInteraction({ open, triggerRefs, menuRefs, focusMenuRef, onClose }: {
  open: boolean;
  triggerRefs: readonly MenuElementRef[];
  menuRefs: readonly MenuElementRef[];
  focusMenuRef: MenuElementRef;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => focusMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus());
    const isInsideMenu = (target: Node) => triggerRefs.some((ref) => ref.current?.contains(target)) || menuRefs.some((ref) => ref.current?.contains(target));
    const onKey = (event: KeyboardEvent) => {
      // The App-level dialog trap may receive the same event first. Avoid
      // moving a menu item twice when a detached menu sits inside a drawer.
      if (event.defaultPrevented) return;
      if (moveMenuFocus(event)) return;
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && isInsideMenu(target)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [focusMenuRef, menuRefs, onClose, open, triggerRefs]);
}

/**
 * Nested task dialogs can open while the detail drawer remains mounted. Keep
 * their focus lifecycle local so the App-level modal effect does not have to
 * observe a boolean that is already true for the parent drawer.
 */
function useDialogFocus(dialogRef: { current: HTMLElement | null }) {
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.contains(document.activeElement)) return;
      const field = dialog.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])');
      (field ?? dialog.querySelector<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])'))?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dialogRef]);
}

/**
 * Anchored ellipsis menu rendered through a portal at fixed viewport
 * coordinates. Placement is measured from the real trigger/menu boxes, so
 * menus flip above near the bottom edge and clamp horizontally instead of
 * relying on any "last row opens upward" assumption or ancestor stacking.
 */
export function EllipsisMenu({ open, label, onToggle, onClose, children, disabled }: {
  open: boolean; label: string; onToggle: () => void; onClose: () => void; children: ReactNode; disabled?: boolean;
}) {
  const { triggerRef, menuRef, style } = useAnchoredMenu(open);
  const triggerRefs = useMemo(() => [triggerRef], [triggerRef]);
  const menuRefs = useMemo(() => [menuRef], [menuRef]);
  usePortalMenuInteraction({ open, triggerRefs, menuRefs, focusMenuRef: menuRef, onClose });
  return <>
    <button
      className="ellipsis-button"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      disabled={disabled}
      ref={(node) => { triggerRef.current = node; }}
      onClick={onToggle}
    ><MoreHorizontal size={17} /></button>
    {open && createPortal(
      <div className="subtask-menu anchored-menu" role="menu" style={style} ref={menuRef}>{children}</div>,
      document.body,
    )}
  </>;
}

export function moveMenuFocus(event: KeyboardEvent) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return false;
  const active = document.activeElement as HTMLElement | null;
  const menu = active?.closest<HTMLElement>('[role="menu"]');
  if (!menu) return false;
  const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'));
  if (!items.length) return false;
  event.preventDefault();
  const current = Math.max(0, items.indexOf(active!));
  const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : event.key === "ArrowDown" ? (current + 1) % items.length : (current - 1 + items.length) % items.length;
  items[next]?.focus();
  return true;
}

type AnyTask = Record<string, any>;

function AppWideSidePanel({ children, className = "", closeLabel, onClose, busy = false }: {
  children: ReactNode;
  className?: string;
  closeLabel: string;
  onClose: () => void;
  busy?: boolean;
}) {
  return renderViewportSurface(
    <div className={`work-os-side-panel-layer ${className}`.trim()}>
      <button type="button" className="work-os-side-panel-scrim" aria-label={closeLabel} disabled={busy} onClick={onClose} />
      {children}
    </div>,
  );
}

/** Every task is a Work OS record; the chip states its own saving state. */
export function taskSourceLabel(task: AnyTask): string {
  return String(task?.provider ?? "") === "local" ? "Work OS" : "Work OS";
}


/** New task: the title and notes are written straight onto the lime card the
 *  task becomes in its panel. Assignees read as names; the full list of people
 *  opens only when someone wants to change them. */
export function TaskComposerModal({ busy, closing = false, title, description, dueDate, today, assignees, options, optionsLoading, onTitle, onDescription, onDueDate, onToggleAssignee, onClose, onSubmit }: {
  busy: boolean; closing?: boolean; title: string; description: string; assignees: string[];
  /** YYYY-MM-DD, or "" for no due date. Saved exactly as shown. */
  dueDate: string; today?: string;
  options: Array<{ id: string; displayName: string; email: string | null }>; optionsLoading: boolean;
  onTitle: (value: string) => void; onDescription: (value: string) => void; onDueDate: (value: string) => void; onToggleAssignee: (id: string) => void;
  onClose: () => void; onSubmit: () => void;
}) {
  const [query, setQuery] = useState("");
  const [peopleOpen, setPeopleOpen] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const peopleButtonRef = useRef<HTMLButtonElement | null>(null);
  const peopleId = useId();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const initial = useRef({ title, description, dueDate, assignees: assignees.join("\u0000") });
  const dirty = title !== initial.current.title || description !== initial.current.description || dueDate !== initial.current.dueDate || assignees.join("\u0000") !== initial.current.assignees;
  const canSubmit = !busy && title.trim().length > 0;
  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty) { setConfirmDiscard(true); return; }
    onClose();
  }, [busy, dirty, onClose]);
  const closePeople = useCallback(() => {
    setPeopleOpen(false);
    setQuery("");
    peopleButtonRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!dirty && !peopleOpen) return;
    // Escape steps back one layer at a time: the calendar, the
    // discard question, the people list, then the draft itself.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector(".paper-datepicker")) return;
      event.preventDefault();
      event.stopPropagation();
      if (confirmDiscard) setConfirmDiscard(false);
      else if (peopleOpen) closePeople();
      else requestClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [closePeople, confirmDiscard, dirty, peopleOpen, requestClose]);
  // A long title wraps and the card grows with it, as it will in the task panel.
  // CSS sizes the field where it can; older macOS web views need the measurement.
  useLayoutEffect(() => {
    const field = titleRef.current;
    if (!field || (typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content"))) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [title]);
  useEffect(() => {
    if (peopleOpen) searchRef.current?.focus();
  }, [peopleOpen]);
  const searchPeople = options.length > 5;
  const needle = query.trim().toLowerCase();
  const matches = searchPeople && needle ? options.filter((person) => `${person.displayName} ${person.email ?? ""}`.toLowerCase().includes(needle)) : options;
  const chosen = assignees.flatMap((id) => options.find((person) => person.id === id) ?? []);
  return <div className={`task-modal-backdrop${closing ? " is-closing" : ""}`} onMouseDown={(event) => { if (event.currentTarget === event.target) requestClose(); }}>
    <section className="task-modal task-draft-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" onKeyDown={(event) => {
      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
      // The title is one line of text that may wrap, so Enter creates the task.
      // Notes keep Enter for new lines and submit with Ctrl or Cmd. Every other
      // control, the discard question included, keeps its own Enter.
      const inNotes = (event.target as HTMLElement).classList.contains("task-draft-notes");
      if (event.target !== titleRef.current && !(inNotes && (event.ctrlKey || event.metaKey))) return;
      event.preventDefault();
      if (canSubmit) onSubmit();
    }}>
      <header>
        <h2 id="task-modal-title">New task</h2>
        <button type="button" aria-label="Close task composer" disabled={busy} onClick={requestClose}><X size={18} /></button>
      </header>
      <div className="task-modal-body task-draft-body">
        <div className="task-draft-card">
          <textarea ref={titleRef} className="task-draft-title" autoFocus rows={1} maxLength={240} aria-label="Task title" placeholder="What needs to get done?" value={title} onChange={(event) => onTitle(event.target.value.replace(/\s*\n\s*/g, " "))} />
          <textarea className="task-draft-notes" rows={3} maxLength={20000} aria-label="Notes (optional)" placeholder="Add notes, links, or what done looks like" value={description} onChange={(event) => onDescription(event.target.value)} />
        </div>
        <div className="task-draft-due">
          <span className="task-draft-label" aria-hidden="true">Due date</span>
          <PaperDatePicker value={dueDate} onChange={onDueDate} label="Due date" placeholder="No due date" today={today} clearable clearLabel="No due date" showIcon disabled={busy} triggerClassName="task-draft-date" />
          {!dueDate && <p className="task-draft-hint">With no date, it counts as due the day after you create it.</p>}
        </div>
        <fieldset className="task-draft-people">
          <legend>Assigned to</legend>
          <div className="task-draft-chosen">
            {optionsLoading
              ? <Skeleton className="task-draft-chip-skeleton" />
              : <>
                {chosen.map((person) => <span className="task-draft-chip" key={person.id}>
                  <PersonMark as="i" personId={person.id} name={person.displayName} />
                  <span title={person.email ?? undefined}>{person.displayName}</span>
                  <button type="button" aria-label={`Remove ${person.displayName}`} disabled={busy} onClick={() => { onToggleAssignee(person.id); peopleButtonRef.current?.focus(); }}><X size={13} aria-hidden="true" /></button>
                </span>)}
                {!chosen.length && <span className="task-draft-unassigned">No one yet</span>}
                {options.length > 0 && <button type="button" ref={peopleButtonRef} className="task-draft-add" aria-expanded={peopleOpen} aria-controls={peopleOpen ? peopleId : undefined} disabled={busy} onClick={() => (peopleOpen ? closePeople() : setPeopleOpen(true))}>
                  {peopleOpen ? "Done" : <><Plus size={14} aria-hidden="true" /> Add people</>}
                </button>}
              </>}
          </div>
          {!optionsLoading && !options.length && <p className="task-draft-empty">No active organization members were found. You can still create this task unassigned.</p>}
          {peopleOpen && <div className="task-draft-picker" id={peopleId}>
            {searchPeople && <div className="task-draft-search">
              <Search size={15} aria-hidden="true" />
              <input ref={searchRef} type="search" aria-label="Find a person" placeholder="Find by name or email" value={query} onChange={(event) => setQuery(event.target.value)} />
              {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); searchRef.current?.focus(); }}><X size={13} aria-hidden="true" /></button>}
            </div>}
            <div className="task-draft-options">
              {!matches.length && <p role="status" className="task-draft-empty">No one matches “{query.trim()}”.</p>}
              {matches.map((person) => <label className="task-draft-option" key={person.id}>
                <input type="checkbox" checked={assignees.includes(person.id)} disabled={busy} onChange={() => onToggleAssignee(person.id)} />
                <strong>{person.displayName}</strong>
                {person.email && person.email !== person.displayName ? <small>{person.email}</small> : null}
              </label>)}
            </div>
          </div>}
        </fieldset>
      </div>
      <footer>{confirmDiscard ? <>
        <span className="task-discard-note" role="status">Discard this task draft?</span>
        <button type="button" disabled={busy} onClick={() => setConfirmDiscard(false)}>Keep editing</button>
        <button type="button" className="primary is-discard" disabled={busy} onClick={onClose}>Discard draft</button>
      </> : <>
        <button type="button" disabled={busy} onClick={requestClose}>Cancel</button>
        <button type="button" className="primary" disabled={!canSubmit} onClick={onSubmit}>{busy ? <><FadeArc size={14} /> Creating…</> : "Create task"}</button>
      </>}</footer>
    </section>
  </div>;
}

function SubtaskActions({ subtask, busy, menuOpen, moveOpen, onMenuToggle, onMoveToggle, onClose, onToggle, onEdit, onMove, onArchive, onDelete, moveTargets }: {
  subtask: AnyTask; busy: boolean; menuOpen: boolean; moveOpen: boolean;
  onMenuToggle: () => void; onMoveToggle: () => void; onClose: () => void; onToggle: () => void; onEdit: () => void;
  onMove: (target: AnyTask) => void; onArchive: () => void; onDelete: () => void; moveTargets: AnyTask[];
}) {
  // Each child carries its own capability payload; parent access never grants
  // a child action. The trigger exists only when at least one management action
  // does, and every item is gated separately.
  const capabilities = (subtask.capabilities ?? {}) as Partial<TaskCapabilities>;
  const canEdit = capabilities.canEdit === true;
  const canMove = capabilities.canMove === true;
  const canArchive = capabilities.canArchive === true;
  const canDelete = capabilities.canDelete === true;
  const canToggle = subtask.completed === true ? capabilities.canReopen === true : capabilities.canComplete === true;
  const canManage = canEdit || canMove || canArchive || canDelete;
  const { triggerRef, menuRef, style } = useAnchoredMenu(menuOpen || moveOpen);
  const triggerRefs = useMemo(() => [triggerRef], [triggerRef]);
  const menuRefs = useMemo(() => [menuRef], [menuRef]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const stableClose = useCallback(() => onCloseRef.current(), []);
  usePortalMenuInteraction({ open: menuOpen || moveOpen, triggerRefs, menuRefs, focusMenuRef: menuRef, onClose: stableClose });
  // Switching between the action list and the move-target step keeps focus
  // inside the same menu; the first enabled item of the new step receives it.
  const previousView = useRef({ menuOpen, moveOpen });
  useEffect(() => {
    const previous = previousView.current;
    previousView.current = { menuOpen, moveOpen };
    if (!menuOpen && !moveOpen) return;
    if (previous.menuOpen === menuOpen && previous.moveOpen === moveOpen) return;
    const frame = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [menuOpen, moveOpen, menuRef]);
  return <div className="subtask-actions">
    {canManage && <button
      className="ellipsis-button"
      aria-label={`Actions for ${safeTaskText(subtask.title, "subtask")}`}
      aria-haspopup="menu"
      aria-expanded={menuOpen || moveOpen}
      disabled={busy}
      ref={(node) => { triggerRef.current = node; }}
      onClick={onMenuToggle}
    ><MoreHorizontal size={17} /></button>}
    {canManage && moveOpen && canMove && renderViewportSurface(<div className="subtask-menu task-detail-menu task-detail-move-menu move-target-menu anchored-menu" role="menu" aria-label="Move subtask to" style={style} ref={menuRef}>
      <button role="menuitem" className="move-target-back" onClick={onMoveToggle}><ChevronLeft size={14} /> Back to actions</button>
      <span>Move to task</span>
      {(moveTargets || []).length ? moveTargets.map((target) => <button role="menuitem" key={target.id} onClick={() => onMove(target)}>{safeTaskText(target.title, "Untitled task")}</button>) : <p>No other open tasks available.</p>}
    </div>)}
    {canManage && menuOpen && !moveOpen && renderViewportSurface(<div className="subtask-menu task-detail-menu anchored-menu" role="menu" style={style} ref={menuRef}>
      {canToggle && <button role="menuitem" onClick={onToggle}>{subtask.completed ? <RotateCcw size={14} /> : <Check size={14} />} {subtask.completed ? "Reopen subtask" : "Mark subtask done"}</button>}
      {canEdit && <button role="menuitem" onClick={onEdit}><Pencil size={14} /> Edit</button>}
      {canMove && <button role="menuitem" aria-haspopup="menu" aria-expanded={moveOpen} onClick={onMoveToggle}><MoveRight size={14} /> Move to <ChevronRight size={13} /></button>}
      {canArchive && <button role="menuitem" onClick={onArchive}><Archive size={14} /> Archive <small>reversible</small></button>}
      {canDelete && <button className="danger" role="menuitem" onClick={onDelete}><Trash2 size={14} /> Delete permanently</button>}
    </div>)}
  </div>;
}

/** The assignment menu sends the whole next set; a person already on the task
 *  is removed rather than duplicated. */
export function toggleAssigneeIds(current: string[], personId: string): string[] {
  return current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId];
}

/** Server payloads carry the id list; local previews may only carry the joined
 *  assignee identities, so both shapes resolve to the same editable set. */
function currentAssigneeIds(task: AnyTask): string[] {
  const ids = Array.isArray(task.assignee_person_ids)
    ? task.assignee_person_ids.filter((id: unknown): id is string => typeof id === "string")
    : [];
  if (ids.length) return ids;
  return Array.isArray(task.assignees)
    ? task.assignees.map((person: AnyTask) => person?.personId).filter((id: unknown): id is string => typeof id === "string")
    : [];
}

/**
 * A menu that lives inside the task drawer. Placement, focus handoff, and the
 * outside-press boundary are shared with the subtask menus, but Escape is
 * claimed in the capture phase: the App-level dialog trap listens later on the
 * document's bubble phase and would otherwise close the whole drawer instead of
 * this menu.
 */
function DetailMenu({ open, label, triggerClassName = "task-detail-property-trigger", menuClassName = "", align = "right", disabled = false, describedBy, trigger, children, onToggle, onClose }: {
  open: boolean; label: string; triggerClassName?: string; menuClassName?: string; align?: "right" | "left"; disabled?: boolean; describedBy?: string;
  trigger: ReactNode; children: ReactNode; onToggle: () => void; onClose: () => void;
}) {
  const { triggerRef, menuRef, style } = useAnchoredMenu(open, align);
  const triggerRefs = useMemo(() => [triggerRef], [triggerRef]);
  const menuRefs = useMemo(() => [menuRef], [menuRef]);
  usePortalMenuInteraction({ open, triggerRefs, menuRefs, focusMenuRef: menuRef, onClose });
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose, open]);
  return <>
    <button
      type="button"
      className={triggerClassName}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-describedby={describedBy}
      disabled={disabled}
      ref={(node) => { triggerRef.current = node; }}
      onClick={onToggle}
    >{trigger}</button>
    {open && renderViewportSurface(
      <div className={`subtask-menu task-detail-menu anchored-menu ${menuClassName}`.trim()} role="menu" aria-label={label} style={style} ref={menuRef}>{children}</div>,
    )}
  </>;
}

/** Every current assignee by name. One the payload cannot identify still counts,
 *  so a person outside the actor's scope never disappears from the record. */
function assigneeNames(task: AnyTask): string[] {
  const people: AnyTask[] = Array.isArray(task.assignees) ? task.assignees.filter((person: AnyTask) => person && typeof person === "object") : [];
  const nameOf = (person: AnyTask | undefined) => (typeof person?.displayName === "string" ? person.displayName.trim() : "") || "Another assignee";
  const ids = currentAssigneeIds(task);
  return ids.length
    ? ids.map((id) => nameOf(people.find((person) => person.personId === id)))
    : people.map(nameOf);
}

/** The open task's facts, each stated once. Status and assignees are edited in
 *  place when the payload's capability flags allow it and read as plain text
 *  otherwise, so nothing advertises a change the server would refuse. */
function TaskDetailProperties({ task, currentDate, readOnly, assignablePeople = [], busy, initialMenu = null, onStatus, onAssign }: {
  task: AnyTask; currentDate: string; readOnly: boolean;
  assignablePeople?: Array<{ id: string; displayName: string; email: string | null }>;
  busy: boolean; initialMenu?: "status" | "actions" | "assignees" | null;
  onStatus: (status: "pending" | "in_progress") => void;
  onAssign?: (personIds: string[]) => void;
}) {
  const capabilities = (task.capabilities ?? {}) as Partial<TaskCapabilities>;
  const [menu, setMenu] = useState<"status" | "assignees" | null>(initialMenu === "actions" ? null : initialMenu);
  const [selected, setSelected] = useState<string[]>(() => currentAssigneeIds(task));
  const statusNoteId = useId();
  const assigneeNoteId = useId();
  const close = useCallback(() => setMenu(null), []);
  const state = displayTaskState(task, currentDate);
  const statusOptions = readOnly ? [] : taskStatusOptions(task, currentDate);
  const statusNote = statusOptions.find((option) => option.note)?.note;
  // An overdue task keeps its control, disabled with the due-date note; an actor
  // who may not change status gets plain text, not a dead control.
  const showStatus = statusOptions.some((option) => !option.disabled || option.note);
  const canAssign = !readOnly && capabilities.canAssign === true && !!onAssign;
  const assignees = currentAssigneeIds(task);
  const names = assigneeNames(task);
  const assignableIds = new Set(assignablePeople.map((person) => person.id));
  // The menu renders only the people this actor may assign. A current assignee
  // outside that scope would be invisible but still ride along in the full next
  // set, so the server would reject every change. Lock the control instead and
  // say why; an empty scoped list means the options are still loading (a
  // canAssign actor always includes themselves), so it is not a scope verdict.
  const assigneeLocked = canAssign && assignablePeople.length > 0 && assignees.some((id) => !assignableIds.has(id));
  const changed = assignees.length !== selected.length || assignees.some((id) => !selected.includes(id));
  const due = typeof task.due_date === "string" && task.due_date
    ? task.due_date.slice(0, 10) === currentDate ? "Today" : formatWorkOsDate(task.due_date)
    : "No date";
  const assigneeText = names.length ? names.join(", ") : "Unassigned";
  return <dl className="task-detail-properties">
    <div><dt>Status</dt><dd>
      {showStatus ? <DetailMenu
        open={menu === "status"}
        label="Task status"
        align="left"
        triggerClassName={`task-detail-property-trigger is-${state}`}
        disabled={busy || statusOptions.every((option) => option.disabled)}
        describedBy={statusNote ? statusNoteId : undefined}
        onToggle={() => setMenu(menu === "status" ? null : "status")}
        onClose={close}
        trigger={<><span>{taskStatusLabel(state)}</span><ChevronDown size={13} aria-hidden="true" /></>}
      >
        {statusOptions.map((option) => <button
          key={option.value}
          role="menuitem"
          disabled={busy || option.disabled}
          onClick={() => { close(); onStatus(option.value); }}
        >
          {option.active ? <Check size={14} aria-hidden="true" /> : <MenuMark />}{option.label}
          {option.note && <small>{option.note}</small>}
        </button>)}
      </DetailMenu> : <span className={`task-detail-property-value is-${state}`}>{taskStatusLabel(state)}</span>}
      {showStatus && statusNote && <small className="task-detail-property-note" id={statusNoteId}>{statusNote}</small>}
    </dd></div>
    <div><dt>Due</dt><dd><span className="task-detail-property-value">{due}</span></dd></div>
    <div><dt>{names.length > 1 ? "Assignees" : "Assignee"}</dt><dd>
      {canAssign ? <DetailMenu
        open={menu === "assignees"}
        label="Change assignees"
        align="left"
        disabled={busy || assigneeLocked}
        describedBy={assigneeLocked ? assigneeNoteId : undefined}
        onToggle={() => { setSelected(assignees); setMenu(menu === "assignees" ? null : "assignees"); }}
        onClose={close}
        trigger={<><span>{assigneeText}</span><ChevronDown size={13} aria-hidden="true" /></>}
      >
        {assignablePeople.length ? assignablePeople.map((person) => {
          const checked = selected.includes(person.id);
          return <button
            key={person.id}
            role="menuitem"
            aria-label={`${checked ? "Remove" : "Add"} ${person.displayName}`}
            onClick={() => setSelected((current) => toggleAssigneeIds(current, person.id))}
          >
            {checked ? <Check size={14} aria-hidden="true" /> : <span className="task-detail-menu-mark" aria-hidden="true" />}{person.displayName}
          </button>;
        }) : <p>No one else is available to assign.</p>}
        <button role="menuitem" className="primary" disabled={busy || !changed || assigneeLocked || !assignablePeople.length} onClick={() => { onAssign?.(selected); close(); }}>Assign</button>
      </DetailMenu> : <span className="task-detail-property-value">{assigneeText}</span>}
      {assigneeLocked && <small className="task-detail-property-note" id={assigneeNoteId}>This task has an assignee outside your assignment scope.</small>}
    </dd></div>
    {task.priority ? <div><dt>Priority</dt><dd><span className="task-detail-property-value">{sentence(String(task.priority))}</span></dd></div> : null}
  </dl>;
}

/** Archive and delete for the open task, beside the drawer's close control.
 *  Editing is the footer's button, so the menu does not repeat it. */
function TaskDetailLifecycleMenu({ task, currentDate, busy, initialOpen = false, onArchive, onDelete }: {
  task: AnyTask; currentDate: string; busy: boolean; initialOpen?: boolean; onArchive: () => void; onDelete: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const close = useCallback(() => setOpen(false), []);
  const actions = taskActionItems(task, currentDate);
  const canArchive = actions.includes("archive");
  const canDelete = actions.includes("delete");
  if (!canArchive && !canDelete) return null;
  return <DetailMenu
    open={open}
    label="More task actions"
    triggerClassName="ellipsis-button"
    menuClassName="task-detail-actions-menu"
    disabled={busy}
    onToggle={() => setOpen((value) => !value)}
    onClose={close}
    trigger={<MoreHorizontal size={17} aria-hidden="true" />}
  >
    {canArchive && <button role="menuitem" disabled={busy} onClick={() => { close(); onArchive(); }}><Archive size={14} aria-hidden="true" /> Archive task <small>reversible</small></button>}
    {canDelete && <button className="danger" role="menuitem" disabled={busy} onClick={() => { close(); onDelete(); }}><Trash2 size={14} aria-hidden="true" /> Delete task</button>}
  </DetailMenu>;
}

/** Adding a subtask is an occasional act, so its fields wait behind one button.
 *  A draft that already exists opens the form, so typed text is never hidden. */
function InlineSubtaskForm({ title, description, busy, onTitle, onDescription, onCreate }: {
  title: string; description: string; busy: boolean;
  onTitle: (value: string) => void; onDescription: (value: string) => void; onCreate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(false);
  const expanded = open || title.length > 0 || description.length > 0;
  useEffect(() => {
    if (expanded || !restoreFocus.current) return;
    restoreFocus.current = false;
    triggerRef.current?.focus();
  }, [expanded]);
  if (!expanded) return <button type="button" className="inline-subtask-open" ref={triggerRef} disabled={busy} onClick={() => setOpen(true)}><Plus size={14} aria-hidden="true" /> Add subtask</button>;
  const cancel = () => { restoreFocus.current = true; onTitle(""); onDescription(""); setOpen(false); };
  return <form className="inline-subtask" aria-label="Add subtask" onSubmit={(event) => { event.preventDefault(); if (busy || !title.trim()) return; setOpen(true); onCreate(); }}>
    <input autoFocus={open} aria-label="Subtask title" value={title} maxLength={240} onChange={(event) => onTitle(event.target.value)} placeholder="What is the next concrete step?" />
    <textarea aria-label="Subtask description (optional)" value={description} maxLength={20000} onChange={(event) => onDescription(event.target.value)} placeholder="Description (optional)" />
    <div className="inline-subtask-actions"><button type="button" disabled={busy} onClick={cancel}>Cancel</button><button type="submit" className="primary" disabled={busy || !title.trim()}>Add subtask</button></div>
  </form>;
}

export function TaskDetailsModal({ details, loading, readOnly, currentDate, busy, subtaskTitle, subtaskDescription, subtaskMenuId, moveMenuId, completionEvidence = [], loadEvidence, onSubtaskTitle, onSubtaskDescription, onSubtaskMenu, onMoveMenu, onSubtaskCreate, onEditTask, onCompleteTask, onAttachEvidence, onDownloadEvidence, onMoveSubtask, onToggleSubtask, onArchiveSubtask, onDeleteSubtask, currentPersonId = null, assignablePeople = [], initialMenu = null, onStatus, onAssign, onArchive, onDelete, onClose }: {
  details: { task: AnyTask; subtasks: AnyTask[]; moveTargets: AnyTask[]; subtaskSync?: { tasks: number | null; syncedAt: string | null; error: string | null } };
  loading: boolean; readOnly: boolean; currentDate: string; busy: boolean;
  subtaskTitle: string; subtaskDescription: string; subtaskMenuId: string | null; moveMenuId: string | null;
  completionEvidence?: TaskEvidenceRecord[];
  loadEvidence: EvidenceLoader;
  onSubtaskTitle: (value: string) => void; onSubtaskDescription: (value: string) => void;
  onSubtaskMenu: (id: string | null) => void; onMoveMenu: (id: string | null) => void;
  onSubtaskCreate: () => void; onEditTask: (task: AnyTask) => void; onCompleteTask?: (completed: boolean) => void; onAttachEvidence?: () => void; onDownloadEvidence?: (evidence: TaskEvidenceRecord) => void; onMoveSubtask: (subtask: AnyTask, target: AnyTask) => void;
  onToggleSubtask: (subtask: AnyTask) => void; onArchiveSubtask: (subtask: AnyTask) => void; onDeleteSubtask: (subtask: AnyTask) => void;
  currentPersonId?: string | null;
  assignablePeople?: Array<{ id: string; displayName: string; email: string | null }>;
  initialMenu?: "status" | "actions" | "assignees" | null;
  onStatus?: (status: "pending" | "in_progress") => void;
  onAssign?: (personIds: string[]) => void;
  onArchive?: () => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const task = details.task;
  const [hideCompleted, setHideCompleted] = useState(false);
  const capabilities = (task.capabilities ?? {}) as Partial<TaskCapabilities>;
  const canEdit = !readOnly && capabilities.canEdit === true;
  const canComplete = !readOnly && !!onCompleteTask && task.completed !== true && capabilities.canComplete === true;
  const canReopen = !readOnly && !!onCompleteTask && task.completed === true && capabilities.canReopen === true;
  const subtasks = Array.isArray(details.subtasks) ? details.subtasks : [];
  const moveTargets = Array.isArray(details.moveTargets) ? details.moveTargets : [];
  const sync = details.subtaskSync;
  const title = safeTaskText(task.title, `Untitled ${taskSourceLabel(task)} task`);
  const project = safeTaskText(task.project?.name, "");
  const milestone = safeTaskText(task.milestone?.name, "");
  // Only a real project or milestone earns the header line: the app's own name
  // says nothing about this task.
  const location = [project && project !== taskSourceLabel(task) ? project : null, milestone || null].filter(Boolean).join(", ");
  const addedAt = typeof task.provider_created_at === "string" && task.provider_created_at ? task.provider_created_at : task.created_at;
  const added = typeof addedAt === "string" && addedAt ? `Added ${formatWorkOsDate(addedAt.slice(0, 10))}` : "";
  const assignedByYou = currentPersonId !== null && typeof task.assigned_by_person_id === "string" && task.assigned_by_person_id === currentPersonId;
  const origin = added ? `${added}${assignedByYou ? ", assigned by you" : ""}` : assignedByYou ? "Assigned by you" : "";
  // A healthy record needs no chip; only an unsaved or unreadable one speaks up.
  const syncWarning = String(task.provider ?? "") !== "local" && (Boolean(task.sync_error) || !task.synced_at);
  const description = safeTaskText(task.description, "");
  const completedSubtasks = subtasks.filter((subtask) => subtask.completed === true).length;
  const visibleSubtasks = hideCompleted ? subtasks.filter(item => !item.completed) : subtasks;
  const dialogRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // Open on the sheet itself so assistive tech announces the task title and
    // the header menu never starts with a focus ring before keyboard use.
    const active = document.activeElement;
    if (!dialogRef.current || (active instanceof Node && dialogRef.current.contains(active))) return;
    dialogRef.current.focus({ preventScroll: true });
  }, []);
  return <AppWideSidePanel className="task-detail-layer" closeLabel="Close task details" onClose={onClose} busy={busy}>
    <section ref={dialogRef} tabIndex={-1} className="task-modal task-detail-modal work-os-side-panel" role="dialog" aria-modal="true" aria-labelledby="task-detail-title">
      <header>
        <div className="task-detail-masthead">
          <span className="task-detail-barcode" aria-hidden="true" />
          <p className="task-detail-location">{location || "Task"}</p>
        </div>
        <div className="task-detail-header-actions">
          {!readOnly && !loading && <TaskDetailLifecycleMenu task={task} currentDate={currentDate} busy={busy} initialOpen={initialMenu === "actions"} onArchive={() => onArchive?.()} onDelete={() => onDelete?.()} />}
          <button aria-label="Close task details" disabled={busy} onClick={onClose}><X size={18} /></button>
        </div>
      </header>
      <div className="task-modal-body">
        {loading ? <><section className="task-detail-intro"><h2 className="task-detail-title" id="task-detail-title">{title}</h2></section><TaskDetailSkeleton /></> : <>
          {readOnly && <div className="task-readonly-banner" role="note"><strong>Historical view</strong><span>Read-only record. Make changes from the current day in Tasks.</span></div>}
          <section className="task-detail-intro"><h2 className="task-detail-title" id="task-detail-title">{title}</h2>{description && <p>{description}</p>}</section>
          {String(task.expected_outcome ?? "").trim() ? <section className="task-detail-outcome" aria-label="Expected outcome"><span>Expected outcome</span><p>{safeTaskText(task.expected_outcome, "")}</p></section> : null}
          <TaskDetailProperties task={task} currentDate={currentDate} readOnly={readOnly} assignablePeople={assignablePeople} busy={busy} initialMenu={initialMenu} onStatus={(status) => onStatus?.(status)} onAssign={onAssign} />
          {(origin || syncWarning) && <p className="task-detail-origin">{origin}{syncWarning && <SyncChip task={task} />}</p>}
          <section className="subtask-section task-detail-subtasks" aria-labelledby="task-detail-subtasks-title">
            <header><h3 id="task-detail-subtasks-title">Subtasks</h3>
              {subtasks.length > 0 && <small>{completedSubtasks} of {subtasks.length} done</small>}
              {completedSubtasks > 0 && <button type="button" className="task-sub-filter" onClick={() => setHideCompleted(!hideCompleted)}>
                {hideCompleted ? "Show completed" : "Hide completed"}
              </button>}
            </header>
            {subtasks.length > 0 && <div className="paper-subtask-progress" style={{ "--subtask-count": subtasks.length } as CSSProperties}><progress aria-label="Subtasks completed" value={completedSubtasks} max={subtasks.length} /><i aria-hidden="true" /></div>}
            {subtasks.length > 0 && !visibleSubtasks.length && <p role="status" className="empty-subtasks">All subtasks are done.</p>}
            {sync?.error && String(task.provider ?? "") !== "local" && <p className="subtask-sync-warning" role="status">Couldn’t refresh subtasks. Showing the last records.</p>}
            {subtasks.length ? <div className="subtask-list">{visibleSubtasks.map((subtask) => {
              const subtaskId = String(subtask.provider_task_id || subtask.id);
              const subtaskState = displayTaskState(subtask, currentDate);
              const subtaskCapabilities = (subtask.capabilities ?? {}) as Partial<TaskCapabilities>;
              const subtaskCanEdit = !readOnly && subtaskCapabilities.canEdit === true;
              const completionAllowed = subtask.completed === true ? subtaskCapabilities.canReopen === true : subtaskCapabilities.canComplete === true;
              return <article key={subtask.id} className={`task-detail-subtask-row${subtask.completed ? " completed" : ""}`}><button type="button" className="task-detail-subtask-check" disabled={readOnly || busy || !completionAllowed} {...taskCheckboxA11y(subtask, false, safeTaskText(subtask.title, "subtask"))} onClick={() => onToggleSubtask(subtask)}>{subtask.completed && <Check size={13} />}</button><div className="task-detail-subtask-copy">{subtaskCanEdit ? <button type="button" className="task-detail-subtask-title" disabled={busy} title="Edit subtask" aria-label={`Edit ${safeTaskText(subtask.title, "subtask")}`} onClick={() => onEditTask(subtask)}>{safeTaskText(subtask.title, "Untitled subtask")}</button> : <strong>{safeTaskText(subtask.title, "Untitled subtask")}</strong>}{safeTaskText(subtask.description, "") && <p>{safeTaskText(subtask.description, "")}</p>}<AssigneeTags task={subtask} /></div><span className={`task-state ${subtaskState}`}>{taskStatusLabel(subtaskState)}</span>{!readOnly && <SubtaskActions
                subtask={subtask} busy={busy}
                menuOpen={subtaskMenuId === subtaskId} moveOpen={moveMenuId === subtaskId}
                onMenuToggle={() => { onSubtaskMenu(subtaskMenuId === subtaskId ? null : subtaskId); onMoveMenu(null); }}
                onMoveToggle={() => onMoveMenu(moveMenuId === subtaskId ? null : subtaskId)}
                onClose={() => { onSubtaskMenu(null); onMoveMenu(null); }}
                onToggle={() => { onSubtaskMenu(null); onMoveMenu(null); onToggleSubtask(subtask); }}
                onEdit={() => onEditTask(subtask)}
                onMove={(target) => onMoveSubtask(subtask, target)}
                onArchive={() => onArchiveSubtask(subtask)}
                onDelete={() => onDeleteSubtask(subtask)}
                moveTargets={moveTargets}
              />}</article>;
            })}</div> : readOnly ? <p className="empty-subtasks">No subtasks were recorded.</p> : null}
            {!readOnly && <InlineSubtaskForm title={subtaskTitle} description={subtaskDescription} busy={busy} onTitle={onSubtaskTitle} onDescription={onSubtaskDescription} onCreate={onSubtaskCreate} />}
          </section>
          <TaskEvidenceList evidence={completionEvidence} loadEvidence={loadEvidence} readOnly={readOnly} busy={busy} completed={task.completed === true} onAttach={onAttachEvidence} onDownload={onDownloadEvidence} />
        </>}
      </div>
      <footer className="task-detail-footer"><div className="task-detail-footer-actions">
        {canEdit && <button disabled={busy} onClick={() => onEditTask(task)}>Edit task</button>}
        {canComplete && <button className="primary" disabled={busy} onClick={() => onCompleteTask?.(true)}><Check size={15} /> Mark complete</button>}
        {canReopen && <button className="primary" disabled={busy} onClick={() => onCompleteTask?.(false)}><RotateCcw size={15} /> Reopen</button>}
        {!canEdit && !canComplete && !canReopen && <button onClick={onClose}>Close</button>}
      </div></footer>
    </section>
  </AppWideSidePanel>;
}

export function TaskRemovalConfirmation({ mode, scope, title, subtaskCount, busy, localTask = false, onCancel, onConfirm }: {
  mode: "archive" | "delete"; scope: "task" | "subtask" | "draft"; title: string; subtaskCount: number; busy: boolean; localTask?: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const permanent = mode === "delete";
  const draft = scope === "draft";
  const source = "Work OS";
  const dialogRef = useRef<HTMLElement | null>(null);
  useDialogFocus(dialogRef);
  return renderViewportSurface(<div className={`task-modal-backdrop confirmation-backdrop${draft ? " paper-eod eod-draft-backdrop" : ""}`}><section ref={dialogRef} className={`delete-confirmation${permanent ? "" : " reversible"}${draft ? " is-draft" : ""}`} role="alertdialog" aria-modal="true" aria-labelledby="delete-confirmation-title" aria-describedby="delete-confirmation-description">
    <span className={permanent ? "danger-icon" : "reversible-icon"}>{permanent ? <Trash2 size={18} /> : <Archive size={18} />}</span>
    <h2 id="delete-confirmation-title">{permanent ? "Permanently delete" : "Archive"} this {scope}?</h2>
    <p id="delete-confirmation-description">{permanent ? <>“{title}” will be permanently removed from {source} and cannot be restored.</> : <>“{title}” will be hidden from active work but retained in Work OS history.</>}{scope === "task" && subtaskCount > 0 ? ` Its ${subtaskCount} remaining subtask${subtaskCount === 1 ? "" : "s"} will also be ${permanent ? "permanently deleted" : "archived"}.` : ""}</p>
    <div><button disabled={busy} onClick={onCancel}>Cancel</button><button className={permanent ? "confirm-delete" : "confirm-archive"} disabled={busy} onClick={onConfirm}>{busy ? (permanent ? "Deleting…" : "Archiving…") : permanent ? (draft ? "Delete draft" : "Delete permanently") : "Archive task"}</button></div>
  </section></div>);
}

/** The editor body, kept separate from the dialog chrome so the exact
 *  input-to-callback wiring the modal renders can be exercised without a DOM. */
const DUE_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function DateLeaf({ value }: { value: string }) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month, day, 12));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day) {
      const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(date);
      return <span className="due-leaf">
        <span className="due-leaf-band"><span>{DUE_MONTHS_SHORT[month]} {year}</span><span>{weekday}</span></span>
        <span className="due-leaf-body"><span className="due-leaf-day">{day}</span><span className="due-leaf-hint">Change date</span></span>
      </span>;
    }
  }
  return <span className="due-leaf is-empty">
    <span className="due-leaf-empty-icon" aria-hidden="true"><CalendarDays size={22} /></span>
    <span className="due-leaf-empty-copy"><b>No due date</b><em>Optional · choose a day</em></span>
  </span>;
}

export function TaskEditModalForm({ title, description, dueDate = "", busy, onTitle, onDescription, onDueDate }: {
  kind: "task" | "subtask"; title: string; description: string; dueDate?: string; busy: boolean;
  onTitle: (value: string) => void; onDescription: (value: string) => void; onDueDate?: (value: string) => void;
}) {
  return <>
    <div className="docket-main">
      <label className="docket-field docket-title-field"><span className="docket-label">Outcome</span><input autoFocus maxLength={240} value={title} onChange={(event) => onTitle(event.target.value)} /></label>
      <label className="docket-field docket-notes-field"><span className="docket-label">Notes</span><textarea maxLength={20000} value={description} onChange={(event) => onDescription(event.target.value)} /></label>
    </div>
    {/* An emptied field means "no due date"; the caller turns "" into an explicit
        null instead of guessing a replacement. */}
    {onDueDate && <aside className="docket-side" aria-label="Schedule">
      <div className="task-edit-due docket-schedule">
        <div className="docket-schedule-head">
          <span className="docket-label">Due date</span>
          {dueDate ? <button type="button" className="due-clear" disabled={busy} onClick={() => onDueDate("")}>Clear</button> : null}
        </div>
        <PaperDatePicker value={dueDate} onChange={onDueDate} label="Due date" placeholder="No due date" clearable clearLabel="Clear due date" disabled={busy} triggerClassName="task-edit-date-trigger" triggerContent={<DateLeaf value={dueDate} />} />
        <small className="docket-note">Open work reads as overdue after this date.</small>
      </div>
    </aside>}
  </>;
}

export function TaskEditModal({ kind, title, description, dueDate = "", busy, onTitle, onDescription, onDueDate, onClose, onSubmit }: {
  kind: "task" | "subtask"; title: string; description: string; dueDate?: string; busy: boolean;
  onTitle: (value: string) => void; onDescription: (value: string) => void; onDueDate?: (value: string) => void;
  onClose: () => void; onSubmit: () => void;
}) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const initial = useRef({ title, description, dueDate });
  const dirty = title !== initial.current.title || description !== initial.current.description || dueDate !== initial.current.dueDate;
  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty) { setConfirmDiscard(true); return; }
    onClose();
  }, [busy, dirty, onClose]);
  useEffect(() => {
    if (!dirty) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector(".paper-datepicker")) return;
      event.preventDefault();
      event.stopPropagation();
      if (confirmDiscard) setConfirmDiscard(false);
      else requestClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [confirmDiscard, dirty, requestClose]);
  useDialogFocus(dialogRef);
  return renderViewportSurface(<div className="task-modal-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) requestClose(); }}><section ref={dialogRef} className={`task-modal task-edit-modal docket-modal${kind === "subtask" || !onDueDate ? " is-single" : ""}`} role="dialog" aria-modal="true" aria-labelledby="edit-task-title" onKeyDown={(event) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    const target = event.target as HTMLElement;
    if (target.tagName !== "INPUT") return;
    if (busy || !title.trim()) return;
    event.preventDefault();
    onSubmit();
  }}>
    <header className="docket-head">
      <div className="docket-title">
        <span className="docket-stamp" aria-hidden="true"><Pencil size={18} strokeWidth={2.2} /></span>
        <h2 id="edit-task-title">Edit {kind}</h2>
      </div>
      <div className="docket-head-actions">
        <span className="docket-barcode" aria-hidden="true" />
        <button type="button" aria-label="Close editor" disabled={busy} onClick={requestClose}><X size={18} /></button>
      </div>
    </header>
    <div className="task-modal-body docket-body">
      <TaskEditModalForm kind={kind} title={title} description={description} dueDate={dueDate} busy={busy} onTitle={onTitle} onDescription={onDescription} onDueDate={onDueDate} />
    </div>
    <footer>{confirmDiscard ? <>
      <span className="task-discard-note" role="status">Discard unsaved changes?</span>
      <button type="button" disabled={busy} onClick={() => setConfirmDiscard(false)}>Keep editing</button>
      <button type="button" className="primary is-discard" disabled={busy} onClick={onClose}>Discard changes</button>
    </> : <>
      <button type="button" disabled={busy} onClick={requestClose}>Cancel</button>
      <button type="button" className="primary" disabled={busy || !title.trim()} onClick={onSubmit}>Save changes</button>
    </>}</footer>
  </section></div>);
}

export function TaskCarryOverFlyout({ groups, busy, onClose, onSurfaceTask, onTaskCompletion, onOpenDay, taskFlight }: {
  groups: Array<{ date: string; label: string; items: Array<{ task: TaskRow; attribution: { date: string | null; reason: string } }> }>;
  busy: boolean; onClose: () => void;
  onSurfaceTask: (task: TaskRow, disposition?: "selected" | "deferred") => void;
  onTaskCompletion: (task: TaskRow, completed: boolean) => void; onOpenDay: (date: string) => void;
  taskFlight?: ReadonlyMap<string, "completing" | "leaving">;
}) {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const [menuId, setMenuId] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenuId(null), []);
  return <AppWideSidePanel className="carry-over-layer carry-flyout-backdrop" closeLabel="Close unfinished work" onClose={onClose} busy={busy}>
    <aside className="carry-flyout work-os-side-panel" role="dialog" aria-modal="true" aria-labelledby="unfinished-work-title">
      <header><div><h2 id="unfinished-work-title">Unfinished work</h2>{total > 0 && <small>{total} task{total === 1 ? "" : "s"} from {groups.length === 1 ? "one earlier day" : `${groups.length} earlier days`}</small>}</div><button aria-label="Close unfinished work" onClick={onClose}><X size={18} /></button></header>
      <div>{groups.length ? groups.map((group) => <section key={group.date}><h3>{group.label}</h3>{group.items.map(({ task, attribution }) => {
        const taskId = String(task.provider_task_id || task.id);
        const title = safeTaskText(task.title, `Untitled ${taskSourceLabel(task)} task`);
        return <article key={task.id}>
          <div className="carry-row-copy"><strong>{title}</strong><small>{attribution.reason === "due" ? "Due on that day" : attribution.reason === "created" ? "Created on that day" : "Previously surfaced"}</small></div>
          <div className="carry-row-actions">
            <button disabled={busy} onClick={() => onSurfaceTask(task)}><Plus size={13} aria-hidden="true" /> Add to today</button>
            <button disabled={busy || taskFlight?.has(taskId)} onClick={() => onTaskCompletion(task, true)}>{taskFlight?.get(taskId) === "completing" ? <FadeArc size={13} /> : <Check size={13} aria-hidden="true" />} Complete</button>
            <DetailMenu
              open={menuId === taskId}
              label={`More actions for ${title}`}
              triggerClassName="ellipsis-button"
              disabled={busy}
              onToggle={() => setMenuId(menuId === taskId ? null : taskId)}
              onClose={closeMenu}
              trigger={<MoreHorizontal size={17} aria-hidden="true" />}
            >
              <button role="menuitem" onClick={() => { closeMenu(); onSurfaceTask(task, "deferred"); }}><CirclePause size={14} aria-hidden="true" /> Defer</button>
              {attribution.date && <button role="menuitem" onClick={() => { closeMenu(); onOpenDay(attribution.date!); }}><ChevronLeft size={14} aria-hidden="true" /> Open original day</button>}
            </DetailMenu>
          </div>
        </article>;
      })}</section>) : <div className="carry-empty"><Check size={20} /><strong>Nothing left behind</strong><span>Earlier work is complete or carried forward.</span></div>}</div>
      <footer><button onClick={onClose}>Close</button></footer>
    </aside>
  </AppWideSidePanel>;
}

export function AssigneeTags({ task }: { task: AnyTask }) {
  const assignees = Array.isArray(task.assignees) ? task.assignees.filter((item) => item && typeof item.displayName === "string") : [];
  if (!assignees.length) return null;
  return <div className="task-assignee-tags" aria-label={`Assigned to ${assignees.map((person) => person.displayName).join(", ")}`}>
    {assignees.slice(0, 3).map((person) => <span key={person.personId || person.displayName} title={person.email || person.displayName}><PersonMark as="i" personId={person.personId} name={person.displayName} />{person.displayName}</span>)}
    {assignees.length > 3 && <span title={assignees.slice(3).map((person) => person.displayName).join(", ")}>+{assignees.length - 3}</span>}
  </div>;
}

export function SyncChip({ task }: { task: AnyTask }) {
  if (String(task.provider ?? "") === "local") return <span className="sync-chip synced">Work OS task</span>;
  if (task.sync_error) return <span className="sync-chip degraded">Details unavailable</span>;
  if (task.synced_at) return <span className="sync-chip synced">Work OS task</span>;
  return <span className="sync-chip awaiting">Saving…</span>;
}

export { sentence, taskKind };

/** Review-workspace loading state: composer-shaped so the draft lands without
 * a layout jump (design §31). One status line, a skeleton body, and an
 * optional quiet escape hatch. */
export function EodLoadingState({ title, detail, progress = null, meter = null, notes = [], stage = "", onDraftAnyway }: {
  title: string;
  detail: string;
  progress?: string | null;
  meter?: ProgressMeter | null;
  /** What to say as this wait grows; restarts whenever `stage` changes. */
  notes?: readonly WaitNote[];
  stage?: string;
  onDraftAnyway?: () => void;
}) {
  return <section className="panel eod-composer eod-loading" role="status" aria-live="polite">
    <header className="eod-loading-status">
      <FadeArc size={20} />
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
        {progress ? <small className="eod-loading-progress">{progress}</small> : null}
        {meter ? <div className="eod-loading-meter" role="progressbar" aria-label="Frames analyzed" aria-valuemin={0} aria-valuemax={meter.max} aria-valuenow={meter.value}>
          <span style={{ width: `${(meter.value / meter.max) * 100}%` }} />
        </div> : null}
        {notes.length ? <WaitNoteLine key={`${title}:${stage}`} notes={notes} /> : null}
        {notes.length ? <WaitElapsed key={title} /> : null}
      </div>
    </header>
    <div className="eod-loading-skeleton" aria-hidden="true">
      <Skeleton className="eod-loading-line is-heading" />
      <Skeleton className="eod-loading-line" />
      <Skeleton className="eod-loading-line is-short" />
      <Skeleton className="eod-loading-line" />
      <Skeleton className="eod-loading-line is-tiny" />
    </div>
    {onDraftAnyway ? <footer className="eod-loading-footer">
      <small>Drafting starts when the analysis finishes; you can draft with the frames that are ready.</small>
      <button type="button" className="quiet-action" onClick={onDraftAnyway}>Draft Anyway</button>
    </footer> : null}
  </section>;
}

export type LoomReadback = {
  title: string | null;
  durationSeconds: number | null;
  createdLocalDate: string | null;
  verdict: string;
  usableForDay: boolean;
  metadataAvailable: boolean;
};

export type LoomAttached = {
  title: string | null;
  durationSeconds: number | null;
  createdLocalDate: string | null;
  verdict: string;
  url: string;
};

/** The prompt for a workday that has not ended. The clock-out reads as inline
 * text, underlined, and behaves like the action it names: it takes the
 * employee to the dashboard, where the Clock out button closes the shift. */
export function EodShiftOpenNotice({ prefix, suffix, onClockOut }: { prefix: string; suffix: string; onClockOut: () => void }) {
  return <p className="eod-shift-open-notice" role="status">
    {prefix} <button type="button" className="eod-inline-action" onClick={onClockOut}>{EOD_SHIFT_OPEN_LINK_LABEL}</button>{suffix}
  </p>;
}

export function EodComposer({ initialMarkdown, source, dayLabel = "today", returnedFeedback = null, redrafting, clockedOut = false, screenshotContext = null, screenshotGallery = null, screenshotResolveSrc, screenshotSyncUnavailable = false, screenshotNotice = null, preparing = null, onDraftAnyway, loomEnabled = false, loomAttached = null, onLoomPreview, onLoomDraft, busy, onRedraft, onDelete, shiftOpen = false, onOpenDashboard, onRefine, onSubmit }: {
  initialMarkdown: string; source: "ai" | "deterministic" | "simulated" | null; dayLabel?: string; returnedFeedback?: { managerNotes: string | null; reviewedAt: string | null } | null; redrafting: boolean; clockedOut?: boolean; screenshotContext?: { processed: number; excluded: number; failed: number; pending: number; hours: EodScreenshotHour[] } | null; screenshotGallery?: EodScreenshotGallery | null; screenshotResolveSrc?: PreviewResolver; screenshotSyncUnavailable?: boolean; screenshotNotice?: string | null; preparing?: { analyzed: number; total: number; pending: number | null } | null; onDraftAnyway?: () => void; loomEnabled?: boolean; loomAttached?: LoomAttached | null; onLoomPreview?: (url: string) => Promise<LoomReadback | null>; onLoomDraft?: (loom: { url: string; transcript?: string }) => Promise<{ ok: boolean; message?: string }>; busy: boolean; onRedraft: () => void; onDelete?: () => void; shiftOpen?: boolean; onOpenDashboard?: () => void; onRefine: (markdown: string, feedback: string, annotations: Array<{ quote: string; comment: string }>) => Promise<boolean>; onSubmit: (markdown: string, idempotencyKey: string) => void;
}) {
  const dayReference = dayLabel === "today" ? "today's" : `${dayLabel}'s`;
  const hasGalleryFrames = (screenshotGallery?.viewable.length ?? 0) > 0 || (screenshotGallery?.processed ?? 0) > 0;
  const pendingFrames = screenshotGallery?.pending ?? screenshotContext?.pending ?? 0;
  const [markdown, setMarkdown] = useState(() => stripPlaceholderBottleneck(initialMarkdown));
  const [feedback, setFeedback] = useState("");
  const [refining, setRefining] = useState(false);
  const [view, setView] = useState<"preview" | "raw">("preview");
  const [annotations, setAnnotations] = useState<Array<{ quote: string; comment: string }>>([]);
  const [pending, setPending] = useState<{ quote: string; rect: SelectionRect } | null>(null);
  const [pendingComment, setPendingComment] = useState("");
  const [loomOpen, setLoomOpen] = useState(false);
  const [loomUrl, setLoomUrl] = useState("");
  const [loomTranscript, setLoomTranscript] = useState("");
  const [loomReading, setLoomReading] = useState(false);
  const [loomDrafting, setLoomDrafting] = useState(false);
  const [loomError, setLoomError] = useState<string | null>(null);
  const [loomReadback, setLoomReadback] = useState<LoomReadback | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const flashTimer = useRef<number | null>(null);
  // A redraft replaces the buffer (and any in-progress edits) by design.
  useEffect(() => { setMarkdown(stripPlaceholderBottleneck(initialMarkdown)); }, [initialMarkdown]);
  useEffect(() => () => { if (flashTimer.current) window.clearTimeout(flashTimer.current); }, []);
  // Report actions compete for the same draft, so a Loom analysis locks them
  // exactly like a redraft or refine does.
  const reportLocked = busy || redrafting || loomDrafting;
  const canSubmit = !!markdown.trim() && !reportLocked && !refining;
  const refineReady = (Boolean(feedback.trim()) || annotations.length > 0) && !reportLocked && !refining;
  // A disabled Submit always names its blocker, so the employee is never left
  // guessing why the report cannot be filed.
  const submitHint = busy
    ? "Submitting…"
    : loomDrafting
      ? "Analyzing your Loom — report actions unlock when it finishes."
      : redrafting
        ? "Waiting for the draft to finish before this can be submitted."
        : refining
          ? "Refine is still running — submit unlocks when it finishes."
          : !markdown.trim()
            ? "The report is empty. Add content in Raw before submitting."
            : null;
  const submit = () => {
    if (!canSubmit) return;
    onSubmit(stripPlaceholderBottleneck(markdown), crypto.randomUUID());
  };
  /** Reads the pasted Loom link's public metadata and day verdict. */
  const readLoom = async () => {
    if (!loomUrl.trim() || !onLoomPreview || loomReading) return;
    setLoomReading(true);
    setLoomError(null);
    try {
      const result = await onLoomPreview(loomUrl.trim());
      setLoomReadback(result);
      if (!result) setLoomError("Loom could not be read. Check the link and try again.");
    } finally {
      setLoomReading(false);
    }
  };
  /** Rebuilds the draft from the analyzed recording. Nothing is filed. */
  const applyLoomToDraft = async () => {
    if (!loomUrl.trim() || !onLoomDraft || loomDrafting) return;
    setLoomDrafting(true);
    setLoomError(null);
    try {
      const result = await onLoomDraft({ url: loomUrl.trim(), ...(loomTranscript.trim() ? { transcript: loomTranscript.trim() } : {}) });
      if (result.ok) {
        setLoomOpen(false);
        setLoomUrl("");
        setLoomTranscript("");
        setLoomReadback(null);
      } else {
        setLoomError(result.message ?? "The Loom could not be analyzed.");
      }
    } finally {
      setLoomDrafting(false);
    }
  };
  /** Selecting text in the preview raises the floating annotation pill. */
  const captureSelection = () => {
    if (view !== "preview" || redrafting || refining) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;
    const quote = selection.toString().replace(/\s+/g, " ").trim();
    if (quote.length < 3) return;
    const range = selection.getRangeAt(0);
    const holder = range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
    if (!holder || !previewRef.current?.contains(holder)) return;
    const box = range.getBoundingClientRect();
    setPending({ quote: quote.slice(0, 300), rect: { top: box.top, left: box.left, width: box.width, height: box.height, bottom: box.bottom } });
    setPendingComment("");
  };
  const addAnnotation = () => {
    if (!pending) return;
    const comment = sanitizeComment(pendingComment);
    if (!isAnnotationCommentValid(comment)) return;
    setAnnotations((current) => [...current, { quote: pending.quote, comment }]);
    setPending(null);
    setPendingComment("");
  };
  /** Flashes the quoted text in the preview so a note stays tied to its source. */
  const flashQuote = (quote: string) => {
    const root = previewRef.current;
    if (!root) return;
    const target = quote.slice(0, 60).toLowerCase();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null = walker.nextNode();
    while (node) {
      const text = (node.textContent ?? "").toLowerCase();
      const index = text.indexOf(target);
      if (index >= 0 && node.parentElement && !node.parentElement.closest(".eod-quote-flash")) {
        const span = document.createElement("span");
        span.className = "eod-quote-flash";
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + target.length);
        range.surroundContents(span);
        span.scrollIntoView({ block: "center", behavior: "smooth" });
        if (flashTimer.current) window.clearTimeout(flashTimer.current);
        flashTimer.current = window.setTimeout(() => {
          if (span.parentNode) {
            span.replaceWith(...Array.from(span.childNodes));
            root.normalize();
          }
        }, 1600);
        return;
      }
      node = walker.nextNode();
    }
  };
  const refine = async () => {
    if (!refineReady) return;
    setRefining(true);
    try {
      if (await onRefine(markdown, feedback, annotations)) {
        setFeedback("");
        setAnnotations([]);
      }
    } finally {
      setRefining(false);
    }
  };
  return <section className="panel eod-composer" aria-label="End-of-day report">
    <header className="eod-composer-header">
      <div className="eod-title-with-pet"><Otto pose="focus" className="otto-eod" /><div><h2>End-of-day report</h2>
      <small>{dayLabel === "today" ? "Today" : dayLabel} · built from the recorded day.</small>
      {clockedOut && <small className="eod-clocked-out-note">Your shift was clocked out automatically when this draft was created.</small>}</div></div>
      <div className="eod-composer-actions">{!shiftOpen ? <button disabled={reportLocked} onClick={onRedraft}>{redrafting ? <><FadeArc size={14} /> Rebuilding…</> : "Rebuild from record"}</button> : null}{onDelete ? <button className="eod-delete-draft" disabled={reportLocked} onClick={onDelete}><Trash2 size={13} /> Delete draft</button> : null}</div>
    </header>
    {returnedFeedback ? <aside className="eod-letter-feedback" aria-label="Manager feedback">
      <AlertCircle size={17} aria-hidden />
      <div>
        <strong>Changes requested</strong>
        {returnedFeedback.managerNotes ? <p>{returnedFeedback.managerNotes}</p> : <p>Update the report and resubmit it for review.</p>}
        {returnedFeedback.reviewedAt ? <small>Reviewed {formatWorkOsDateTime(returnedFeedback.reviewedAt)}</small> : null}
      </div>
    </aside> : null}
    {shiftOpen && onOpenDashboard ? <EodShiftOpenNotice prefix={EOD_SHIFT_OPEN_REBUILD_PREFIX} suffix={EOD_SHIFT_OPEN_SUFFIX.companionRebuild} onClockOut={onOpenDashboard} /> : null}
    {preparing && <div className="eod-screenshot-preparing" role="status">
      <FadeArc size={14} />
      <span>
        <strong>Preparing Worktivity analysis…</strong>
        <small>{preparing.pending == null
          ? `Checking ${dayReference} screenshots.`
          : `${preparing.analyzed} of ${preparing.total} frames analyzed${preparing.pending > 0 ? ` — ${preparing.pending} still analyzing` : ""}.`}</small>
      </span>
      {onDraftAnyway && <button type="button" className="quiet-action" onClick={onDraftAnyway}>Draft Anyway</button>}
    </div>}
    {screenshotNotice && !preparing && <p className="eod-screenshot-unavailable" role="status">Screenshot context: {screenshotNotice}</p>}
    {(hasGalleryFrames || pendingFrames > 0 || (source === "ai" && screenshotContext)) && <details className="eod-screenshot-context" open={false}><summary>{(screenshotGallery?.processed ?? screenshotContext?.processed ?? 0)} screenshot sample{(screenshotGallery?.processed ?? screenshotContext?.processed ?? 0) === 1 ? "" : "s"} analyzed for this day{pendingFrames > 0 ? ` · ${pendingFrames} still analyzing` : ""}</summary><div className="eod-screenshot-body"><p>Sampled activity context only. It does not prove task completion, effort, or output quality.</p><EodScreenshotPanel context={source === "ai" ? screenshotContext : null} gallery={screenshotGallery} resolveSrc={screenshotResolveSrc} /></div></details>}
    {source === "ai" && screenshotSyncUnavailable && <p className="eod-screenshot-unavailable" role="status">Screenshot context was unavailable for this draft. It uses {dayReference} recorded work only.</p>}
    {loomEnabled && <div className="eod-loom">
      <button type="button" className={`eod-loom-toggle ${loomOpen ? "active" : ""}`} aria-expanded={loomOpen} onClick={() => { setLoomOpen((current) => !current); setLoomError(null); }}>
        <Video size={14} /> {loomOpen ? "Cancel Loom analysis" : "Recorded a Loom instead?"}
      </button>
      {loomAttached ? <p className="eod-loom-readback" role="status">In this draft: {loomAttached.title ?? "Loom recording"}{formatLoomLength(loomAttached.durationSeconds)} · recorded {loomAttached.createdLocalDate ? formatWorkOsDate(loomAttached.createdLocalDate) : "an unverified date"}{loomAttached.verdict === "unknown" ? " (unverified)" : ""}.</p> : null}
      {loomOpen ? <div className="eod-loom-panel" role="group" aria-label="Loom analysis">
        <p className="eod-loom-hint">Paste your Loom link and Work OS rebuilds the draft from what you said — the recording never has to be a second EOD, and no video is stored.</p>
        <div className="eod-loom-row">
          <input value={loomUrl} onChange={(event) => { setLoomUrl(event.target.value); setLoomReadback(null); setLoomError(null); }} placeholder="https://www.loom.com/share/…" maxLength={500} aria-label="Loom share link" />
          <button type="button" disabled={!loomUrl.trim() || loomReading} onClick={() => void readLoom()}>{loomReading ? "Reading…" : "Read Loom"}</button>
        </div>
        {loomReadback?.metadataAvailable ? <p className={`eod-loom-readback ${loomReadback.usableForDay ? "" : "is-warning"}`} role="status">
          {loomReadback.title ?? "Loom recording"}{formatLoomLength(loomReadback.durationSeconds)} · recorded {loomReadback.createdLocalDate ? formatWorkOsDate(loomReadback.createdLocalDate) : "an unverified date"}{loomReadback.usableForDay ? "" : ` — it can't be used for ${dayReference} report`}.
        </p> : null}
        {loomReadback && !loomReadback.metadataAvailable ? <p className="eod-loom-readback is-warning" role="status">Loom returned no public metadata — the recording may be private. Paste the transcript so the draft can still use what you said.</p> : null}
        <details className="eod-loom-transcript">
          <summary>Paste transcript (optional)</summary>
          <textarea value={loomTranscript} onChange={(event) => setLoomTranscript(event.target.value)} rows={3} maxLength={50000} placeholder="In Loom open Transcript, then Copy — paste it here so the draft can use what you said." aria-label="Loom transcript" />
        </details>
        <div className="eod-loom-actions">
          <small>Analysis only shapes this draft. It never files an update, task, or evidence row.</small>
          <button type="button" className="primary" disabled={!loomUrl.trim() || loomDrafting || redrafting || loomReadback?.usableForDay === false} onClick={() => void applyLoomToDraft()}>{loomDrafting || redrafting ? "Analyzing…" : "Analyze and rebuild draft"}</button>
        </div>
        {loomError ? <p className="eod-loom-error" role="alert">{loomError}</p> : null}
      </div> : null}
    </div>}
    <section className="eod-report" aria-label="Report draft">
      <div className="eod-report-head">
        <span>Report</span>
        {annotations.length > 0 && <small className="eod-note-count">{annotations.length} note{annotations.length === 1 ? "" : "s"}</small>}
        <div className="eod-view-toggle" role="group" aria-label="Report view">
          <button type="button" aria-pressed={view === "preview"} className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}>Preview</button>
          <button type="button" aria-pressed={view === "raw"} className={view === "raw" ? "active" : ""} onClick={() => setView("raw")}>Raw</button>
        </div>
      </div>
      {view === "preview"
        ? <div className="eod-preview" ref={previewRef} onMouseUp={captureSelection} onKeyUp={captureSelection} aria-label="Report preview" aria-live="polite"><EodReportDocument markdown={markdown} /></div>
        : <textarea className="eod-raw" value={markdown} rows={18} onChange={(event) => setMarkdown(event.target.value)} aria-label="End-of-day report draft" spellCheck={false} />}
    </section>
    {annotations.length > 0 && <section className="eod-notes" aria-label="Draft notes">
      <header><span>Draft notes</span><small>Sent with the Refine draft action. Select text in the preview to add another.</small></header>
      <ul>{annotations.map((annotation, index) => <li key={`${annotation.quote.slice(0, 24)}:${index}`}>
        <button type="button" className="eod-note-quote" title="Show this text in the draft" onClick={() => flashQuote(annotation.quote)}>“{annotation.quote.length > 90 ? `${annotation.quote.slice(0, 90)}…` : annotation.quote}”</button>
        <span className="eod-note-comment">{annotation.comment}</span>
        <button type="button" className="eod-note-remove" aria-label="Remove this note" onClick={() => setAnnotations((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={12} /></button>
      </li>)}</ul>
    </section>}
    <section className="eod-refine" aria-label="Draft feedback">
      <span>Refine this draft</span>
      <small>Select text in the preview to add a note, or describe the change.</small>
      <textarea value={feedback} rows={2} maxLength={2000} placeholder="For example: make the summary shorter and mention the client handoff." onChange={(event) => setFeedback(event.target.value)} aria-label="Feedback for refining this draft" />
      <div className="eod-refine-actions"><button disabled={!refineReady} onClick={() => void refine()}>{refining ? <><FadeArc size={14} /> Refining…</> : "Refine draft"}</button></div>
    </section>
    <footer><small>{submitHint ?? "Nothing is filed until you submit."}</small><button className="primary" disabled={!canSubmit} onClick={submit}>{busy ? "Submitting…" : "Submit EOD"}</button></footer>
    {pending && <SelectionAnnotator quote={pending.quote} anchor={pending.rect} value={pendingComment} canSave={isAnnotationCommentValid(pendingComment)} disabled={busy || redrafting || refining} onChange={setPendingComment} onSave={addAnnotation} onCancel={() => { setPending(null); setPendingComment(""); }} />}
  </section>;
}
