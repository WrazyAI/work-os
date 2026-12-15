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
function Test({personId,tasks,revision,blocked}:{personId:string;tasks:TaskRow[];revision:number;blocked?:string[]}){
  state=useUpNext({personId,organizationId:"org",tasks,date:"today",revision:String(revision),enabled:true,blocked});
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
it("a plan blocker hides a due suggestion but marks a manual pin as blocked",async()=>{
  await act(async()=>root.render(<Test tasks={[a,b]} personId="me" revision={1} blocked={["b"]}/>));
  expect(state.task).toBeNull();
  await act(async()=>state.pin(b));
  expect(state.task).toMatchObject({id:"b",blocked:true});
});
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
it("does not cache a response from a different workday as an abstention",async()=>{
  request.mockResolvedValueOnce({...response,date:"yesterday"});
  await mount();
  expect(state.task).toBeNull();
  act(()=>root.unmount());
  root=createRoot(document.createElement("div"));
  await mount();
  expect(state.task?.id).toBe("b");
});
it("rechecks access after unpinning and repinning a task outside the page",async()=>{
  await mount([b]);
  request.mockResolvedValueOnce({task:a});
  await act(async()=>state.pin(a));
  await act(async()=>state.unpin());
  request.mockRejectedValueOnce({status:404});
  await act(async()=>state.pin(a));
  expect(state.task?.id).not.toBe("a");
});
it("never renders a fabricated reason or unsupported plan membership",async()=>{
  request.mockResolvedValueOnce({...response,choice:{...response.choice,reason:"Made up"}});
  await mount();
  expect(state.reason).toBe("Due today.");
  request.mockResolvedValueOnce({...response,choice:{taskId:"b",reason:"In plan",evidence:"plan"}});
  await mount([a,b],"me",2);
  expect(state.task).toBeNull();
});
it("drops stale evidence after a due date changes",async()=>{
  await mount([a,{...b,due_date:"today"}]);
  expect(state.task?.id).toBe("b");
  request.mockResolvedValue({date:"today",choice:null});
  await mount([a,{...b,due_date:"tomorrow"}]);
  expect(state.task).toBeNull();
});
it("a failed completion keeps a manual pin; a confirmed completion releases it",async()=>{
  await mount();
  await act(async()=>state.pin(a));
  await mount([{...a,pending_status:"failed"},b]);
  await mount();
  expect(state.source).toBe("pin");
  expect(state.task?.id).toBe("a");
  await mount([{...a,completed:true},b]);
  expect(state.source).toBe("otto");
  expect(state.task?.id).toBe("b");
});
it("retires an off-page pin on confirmation, but never a later replacement",async()=>{
  await mount();
  request.mockResolvedValueOnce({task:a});
  await act(async()=>state.pin(a));
  await mount([b]);
  expect(state.task?.id).toBe("a");
  const complete=state.confirmRemoval;
  await act(async()=>complete?.(a));
  expect(state.task?.id).toBe("b");
  await act(async()=>state.pin(b));
  await act(async()=>complete?.(a));
  expect(state.source).toBe("pin");
  expect(state.task?.id).toBe("b");
});
