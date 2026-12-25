import { createContext, useContext, useState, type ReactNode } from "react";
import "./task-record-view.css";
import { Tabs } from "../ui/Choice";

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
    <Tabs label="Tasks and recaps view" panelId="task-records" items={[{ id: "tasks", label: "Tasks" }, { id: "recaps", label: "Recaps" }]} value={view} onChange={onChange} />
  );
}
