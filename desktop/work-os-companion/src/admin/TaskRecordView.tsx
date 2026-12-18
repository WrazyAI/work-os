import { createContext, useContext, useState, type ReactNode } from "react";
import { Activity, ListChecks } from "lucide-react";
import "./task-record-view.css";

export type TaskRecordView = "tasks" | "recaps";

type TaskRecordViewContextValue = {
  view: TaskRecordView;
  setView: (view: TaskRecordView) => void;
};

const TaskRecordViewContext = createContext<TaskRecordViewContextValue | null>(null);

/** Owns the Tasks / Recaps switch while the administration shell renders the
 * masthead and the page body in different places. Standalone pages (tests and
 * previews without the shell) fall back to their own local state. */
export function TaskRecordViewProvider({ view, onChange, children }: {
  view: TaskRecordView;
  onChange: (view: TaskRecordView) => void;
  children: ReactNode;
}) {
  return (
    <TaskRecordViewContext.Provider value={{ view, setView: onChange }}>
      {children}
    </TaskRecordViewContext.Provider>
  );
}

export function useTaskRecordView(initialView: TaskRecordView = "tasks"): TaskRecordViewContextValue & { shared: boolean } {
  const shared = useContext(TaskRecordViewContext);
  const [localView, setLocalView] = useState<TaskRecordView>(initialView);
  if (shared) return { view: shared.view, setView: shared.setView, shared: true };
  return { view: localView, setView: setLocalView, shared: false };
}

/** Decides whether the labeled switch fits beside the title without pushing
 * the masthead actions. The shell measures its real rendered widths. */
export function taskRecordViewFits({ availableWidth, coreWidth, gap, switchWidth }: {
  availableWidth: number;
  coreWidth: number;
  gap: number;
  switchWidth: number;
}): boolean {
  return coreWidth + gap + switchWidth <= availableWidth;
}

export function TaskRecordViewSwitch({ view, onChange, iconOnly = false, measurement = false }: {
  view: TaskRecordView;
  onChange: (view: TaskRecordView) => void;
  iconOnly?: boolean;
  measurement?: boolean;
}) {
  return (
    <div
      className={`admin-record-views${iconOnly ? " is-icon-only" : ""}`}
      role="tablist"
      aria-label="Tasks and recaps view"
      data-task-record-switch="true"
    >
      <button
        type="button"
        role="tab"
        aria-selected={view === "tasks"}
        className={view === "tasks" ? "is-active" : undefined}
        title={iconOnly ? "Tasks" : undefined}
        aria-label={iconOnly ? "Tasks" : undefined}
        tabIndex={measurement ? -1 : undefined}
        onClick={() => onChange("tasks")}
      >
        <ListChecks size={15} aria-hidden />
        {iconOnly ? null : <span>Tasks</span>}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={view === "recaps"}
        className={view === "recaps" ? "is-active" : undefined}
        title={iconOnly ? "Recaps" : undefined}
        aria-label={iconOnly ? "Recaps" : undefined}
        tabIndex={measurement ? -1 : undefined}
        onClick={() => onChange("recaps")}
      >
        <Activity size={15} aria-hidden />
        {iconOnly ? null : <span>Recaps</span>}
      </button>
    </div>
  );
}
