// @vitest-environment happy-dom
import {act, StrictMode} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi,beforeEach,afterEach} from "vitest";
import {useUpNext,type UpNextController} from "./useUpNext";
import type {TaskRow} from "./taskWorkspace";
const request=vi.hoisted(()=>vi.fn());
vi.mock("./api",()=>({apiRequest:request}));
const a={id:"a",title:"private title",assignee_person_ids:["me"]};
const b={...a,id:"b",due_date:"today"};
const response={date:"today",choice:{taskId:"b",reason:"Due today.",evidence:"due"}};
let state:UpNextController;
let root:ReturnType<typeof createRoot>;
function Test({personId,tasks,revision}:{personId:string;tasks:TaskRow[];revision:number}){
  state=useUpNext({personId,organizationId:"org",tasks,date:"today",revision:String(revision),enabled:true});
  return null;
}
async function mount(tasks:TaskRow[]=[a,b],personId="me",revision=1){
  await act(async()=>root.render(<Test tasks={tasks} personId={personId} revision={revision}/>));
}
beforeEach(()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  localStorage.clear();
  request.mockReset().mockResolvedValue(response);
  root=createRoot(document.createElement("div"));
});
afterEach(()=>{act(()=>root.unmount());vi.unstubAllGlobals()});
it("a late result cannot replace a pin or cross scopes",async()=>{
  let resolve!:(value:typeof response)=>void;
  request.mockReturnValueOnce(new Promise(r=>{resolve=r}));
  await mount();
  await mount();
  expect(request).toHaveBeenCalledTimes(1);
  await act(async()=>state.pin(a));
  await act(async()=>resolve(response));
  expect(state.task?.id).toBe("a");
  expect(JSON.stringify(localStorage)).not.toContain(a.title);
  await mount([],"another");
  expect(state.task).toBeNull();
});
it("resolves a saved pin outside the page, keeping it during failures",async()=>{
  await mount();
  await act(async()=>state.pin(a));
  act(()=>root.unmount());
  root=createRoot(document.createElement("div"));
  request.mockReset().mockResolvedValue({date:"today",choice:null}).mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce({task:a});
  await mount([b]);
  expect(state.status).toBe("error");
  await act(async()=>state.retry());
  expect(state.task?.id).toBe("a");
  await mount([{...a,assignee_person_ids:[]}]);
  expect(state.task).toBeNull();
});
it("dismissal lasts through reloads and an edited plan cannot reselect the excluded item",async()=>{
  await mount();
  expect(state.source).toBe("otto");
  await act(async()=>state.dismiss());
  await mount();
  expect(request).toHaveBeenCalledTimes(1);
  await mount([a,b],"me",2);
  expect(state.task).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
});
it("deduplicates the same request during a strict remount",async()=>{
  await act(async()=>root.render(<StrictMode><Test tasks={[a,b]} personId="me" revision={1}/></StrictMode>));
  expect(request).toHaveBeenCalledTimes(1);
});
it("drops stale evidence after a due date changes",async()=>{
  await mount([a,{...b,due_date:"today"}]);
  expect(state.task?.id).toBe("b");
  request.mockResolvedValue({date:"today",choice:null});
  await mount([a,{...b,due_date:"tomorrow"}]);
  expect(state.task).toBeNull();
});
