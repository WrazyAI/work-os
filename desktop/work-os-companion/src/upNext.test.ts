import {expect, it} from "vitest";
import {canPinTask, evidenceLabels, readSelection, stillRelevant} from "./upNext";
it("allows only assigned open parents",()=>{
  const task={id:"a",assignee_person_ids:["a","b"]};
  expect(canPinTask(task,"b")).toBe(true);
  expect(canPinTask(task,"c")).toBe(false);
  for(const patch of [{completed:true},{parent_task_id:"x"},{pending_status:"failed"}]){
    expect(canPinTask({...task,...patch},"b")).toBe(false);
  }
});
it("keeps the pin but resets yesterday’s suppressions",()=>{
  expect(readSelection(JSON.stringify({pin:"a",date:"yesterday",excluded:["b"]}),"today")).toMatchObject({pin:"a",excluded:[]});
});
it("keeps high and urgent priority evidence truthful",()=>{
  expect(evidenceLabels.priority).toBe("Marked high priority.");
  expect(evidenceLabels.urgent).toBe("Marked urgent priority.");
  const urgent={id:"a",priority:"urgent"};
  expect(stillRelevant(urgent,{taskId:"a",evidence:"urgent"},"2026-12-15",[])).toBe(true);
  expect(stillRelevant(urgent,{taskId:"a",evidence:"priority"},"2026-12-15",[])).toBe(false);
  expect(stillRelevant({...urgent,priority:"high"},{taskId:"a",evidence:"priority"},"2026-12-15",[])).toBe(true);
  expect(stillRelevant({...urgent,priority:"high"},{taskId:"a",evidence:"urgent"},"2026-12-15",[])).toBe(false);
  expect(readSelection(JSON.stringify({date:"2026-12-15",excluded:[],choice:{taskId:"a",evidence:"urgent"}}),"2026-12-15").choice).toEqual({taskId:"a",evidence:"urgent"});
});
