import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { apiRequest } from "./api";
import { canPinTask, evidenceLabels, readSelection, stillRelevant, type Choice, type Selection } from "./upNext";
import type { TaskRow } from "./taskWorkspace";

type UpNextInput = {
  personId: string; organizationId: string; date: string; revision: string;
  enabled: boolean; tasks: TaskRow[]; refresh?: string;
  planned?: readonly string[];
  blocked?: readonly string[];
};

function restore(key: string, date: string) {
  try { return readSelection(localStorage.getItem(key), date); }
  catch { return readSelection(null, date); }
}

export type UpNextController = ReturnType<typeof useUpNext>;

export function useUpNext({ personId, organizationId, date, revision, enabled, tasks, refresh, planned = [], blocked = [] }: UpNextInput) {
  const key = `work-os:up-next:${organizationId}:${personId}`;
  const [saved, setSaved] = useState(() => ({ key, data: restore(key, date) }));
  const [lookup, setLookup] = useState<{ key: string; task?: TaskRow; error?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  useLayoutEffect(() => { generation.current++; }, [key, date, revision, enabled]);
  const current = saved.key === key && saved.data.date === date;
  const data = current ? saved.data : readSelection(null, date);
  const choice = data.revision === revision ? data.choice : undefined;
  const id = data.pin || choice?.taskId;
  const pageTask = id ? tasks.find(task => task.id === id) : undefined;
  const lookupKey = JSON.stringify([key, date, id, refresh, attempt]);
  const resolved = lookup?.key === lookupKey ? lookup : undefined;
  const candidate = pageTask ?? resolved?.task;
  const row: TaskRow | undefined = candidate && (blocked.includes(candidate.id) || blocked.includes(candidate.provider_task_id)
    || [candidate.status, candidate.workflow_status].some(value => value === "blocked" || value === "waiting"))
    ? { ...candidate, blocked: true } : candidate;
  const canPin = (task: TaskRow) => enabled && canPinTask(task, personId);
  const eligible = row && canPin(row) && (data.pin || (choice && stillRelevant(row, choice, date, planned)));
  const task = enabled && eligible ? row : null;
  const retire = Boolean(enabled && row && !row.pending_status && !eligible);

  function save(next: Selection) {
    generation.current++;
    setLookup(undefined);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session-only if storage is unavailable. */ }
    setSaved({ key, data: next });
  }

  useEffect(() => {
    if (!current) {
      setSaved({ key, data: restore(key, date) });
      setLookup(undefined);
      return;
    }
    if (!enabled || !personId || !organizationId || !date) return;
    const request = ++generation.current;
    const stale = () => generation.current !== request;
    const clear = () => save({ ...data, pin: undefined, choice: undefined,
      excluded: id ? [...data.excluded, id].slice(-100) : data.excluded });
    if (retire) { clear(); return; }
    if (id && !pageTask && !resolved) {
      void apiRequest<{ task: TaskRow; subtasks?: TaskRow[] }>(`/api/work-os/me/tasks/${encodeURIComponent(id)}`, {}, { organizationId })
        .then(result => {
          if (stale()) return;
          if (result.task.id !== id) { clear(); return; }
          setLookup({ key: lookupKey, task: { ...result.task, subtasks: result.subtasks } });
        }).catch(error => {
          if (stale()) return;
          if (error.status === 404 || error.status === 403) clear();
          else setLookup({ key: lookupKey, error: true });
        });
    } else if (!id && choice === undefined) {
      const commit = (answer: Choice | null) => {
        if (!stale()) save({ ...data, revision, choice: answer && !data.excluded.includes(answer.taskId)
          ? { taskId: answer.taskId, evidence: answer.evidence } : null });
      };
      // A synchronous mount/cleanup cycle should not spend a model request.
      queueMicrotask(() => {
        if (stale()) return;
        void apiRequest<{ date: string; choice: Choice | null }>("/api/work-os/me/up-next", {
          method: "POST", body: JSON.stringify({ excludedIds: data.excluded }),
        }, { organizationId }).then(result => {
          if (result.date === date) commit(result.choice);
        }).catch(() => commit(null));
      });
    }
    return () => { generation.current++; };
  // Page identity changes on background refresh. Only membership and eligibility
  // should invalidate a request; off-page details also follow the day timestamp.
  }, [current, saved, enabled, key, personId, organizationId, date, revision, id, !!pageTask, retire, id ? lookupKey : "", resolved]);

  const source = data.pin ? "pin" as const : choice ? "otto" as const : null;
  function remove(dismiss: boolean) {
    save({ date, revision, choice: dismiss ? null : undefined,
      excluded: id ? [...data.excluded, id].slice(-100) : data.excluded });
  }
  const active = useRef({key, id, remove});
  useLayoutEffect(() => { active.current = { key, id, remove }; });
  return {
    task, source, reason: source === "otto" && choice && task ? evidenceLabels[choice.evidence] : undefined,
    confirmRemoval: (removed: TaskRow) => {
      if (active.current.key === key && active.current.id && active.current.id === removed.id) active.current.remove(false);
    },
    status: resolved?.error ? "error" : id && !task ? "loading" : "ready",
    canPin,
    pin: (next: TaskRow) => { if (canPin(next)) save({ ...data, pin: next.id, choice: undefined }); },
    unpin: () => remove(false), dismiss: () => remove(true),
    retry: () => setAttempt(value => value + 1),
  };
}
