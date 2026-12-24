import { createContext, useContext, useState, type ReactNode } from "react";
import { Activity, ListChecks } from "lucide-react";
import "./task-record-view.css";

export type TaskRecordView = "tasks" | "recaps";

type TaskRecordViewContextValue = {
  view: TaskRecordView;
  setView: (view: TaskRecordView) => void;
};

const TaskRecordViewContext = createContext<TaskRecordViewContextValue | null>(null);

/** Lets the administration shell own which record is open, because links from
 * other sections choose it. Standalone pages (tests and previews without the
 * shell) fall back to their own local state. */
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

export function useTaskRecordView(initialView: TaskRecordView = "tasks"): TaskRecordViewContextValue {
  const shared = useContext(TaskRecordViewContext);
  const [localView, setLocalView] = useState<TaskRecordView>(initialView);
  return shared ?? { view: localView, setView: setLocalView };
}

export function TaskRecordViewSwitch({ view, onChange }: {
  view: TaskRecordView;
  onChange: (view: TaskRecordView) => void;
}) {
  return (
    <div className="admin-record-views" role="tablist" aria-label="Tasks and recaps view">
      <button type="button" role="tab" aria-selected={view === "tasks"} className={view === "tasks" ? "is-active" : undefined} onClick={() => onChange("tasks")}>
        <ListChecks size={15} aria-hidden />Tasks
      </button>
      <button type="button" role="tab" aria-selected={view === "recaps"} className={view === "recaps" ? "is-active" : undefined} onClick={() => onChange("recaps")}>
        <Activity size={15} aria-hidden />Recaps
      </button>
    </div>
  );
}
