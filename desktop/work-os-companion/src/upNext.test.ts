import {expect, it} from "vitest";
import {canPinTask, readSelection} from "./upNext";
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
