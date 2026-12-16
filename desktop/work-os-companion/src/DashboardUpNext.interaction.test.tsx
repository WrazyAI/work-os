// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ActiveWorkdayDashboard, previewRows } from "./DashboardSurface";
import { buildWorkdayDashboardModel } from "./dashboardModel";
import { shiftPulse } from "./shiftPulse";

const tasks = Array.from({length:6},(_,i)=>({id:String(i),title:`Task ${i}`,completed:false}));
it("lifts before limiting the queue",()=>{
  expect(previewRows(tasks,"0")).toEqual(tasks.slice(1));
  expect(previewRows(tasks,"other")).toHaveLength(5);
});
it("keeps the suggestion accessible across tabs without duplicating its task",async()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const host=document.createElement("div");
  const root=createRoot(host);
  document.body.append(host);
  const noop=()=>{};
  const model=buildWorkdayDashboardModel({active:true,paused:false,currentDate:"2026-12-15",shift:null,attendance:null,pulse:shiftPulse(null,null,new Date(),false),tasks,carryover:[],focus:"Focus",focusSource:"Your focus note"},Date.now());
  const next={task:tasks[0],source:"otto" as const,status:"ready",reason:"Due today.",pin:vi.fn(),dismiss:vi.fn(),canPin:()=>true,unpin:noop,retry:noop,confirmRemoval:noop};
  await act(async()=>root.render(<ActiveWorkdayDashboard model={model} upNext={next} tasks={tasks} previousTasks={[]} otherTasks={[]} currentDate="2026-12-15" onOpenTasks={noop} onOpenCarryover={noop} onOpenFocus={noop} onOpenTask={noop} onToggleTask={noop}/>));
  expect(host.querySelectorAll('[data-task-id="0"]')).toHaveLength(1);
  expect(host.textContent).toContain("Task 5");
  expect(host.querySelector('[aria-selected="true"]')?.textContent).toContain("Today 6");
  expect(host.textContent).toContain("Showing 5 of 6 open");
  const click=(label:string)=>act(()=>Array.from(host.querySelectorAll("button")).find(b=>(b.getAttribute("aria-label")||b.textContent)?.includes(label))!.click());
  await click("Yesterday");
  expect(host.textContent).toContain("Due today.");
  const renderFlight=(pending:boolean)=>act(async()=>root.render(<ActiveWorkdayDashboard model={model} upNext={next} taskFlight={pending?new Map([["0","completing"]]):undefined} tasks={tasks} previousTasks={[]} otherTasks={[]} currentDate="2026-12-15" onOpenTasks={noop} onOpenCarryover={noop} onOpenFocus={noop} onOpenTask={noop} onToggleTask={noop}/>));
  const check=host.querySelector<HTMLButtonElement>(".up-next .dashboard-task-check")!;
  check.focus();
  check.click();
  await renderFlight(true);
  expect(check.disabled).toBe(false);
  expect(check.getAttribute("aria-disabled")).toBe("true");
  await renderFlight(false);
  expect(document.activeElement).toBe(check);
  expect(host.querySelector('[aria-selected="true"]')?.textContent).toContain("Yesterday");
  await click("Pin Task 0");
  expect(next.pin).toHaveBeenCalledWith(tasks[0]);
  await click("Dismiss");
  expect(next.dismiss).toHaveBeenCalled();
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
