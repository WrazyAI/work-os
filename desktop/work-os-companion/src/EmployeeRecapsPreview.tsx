import { useEffect, useState } from "react";
import { TaskRecordViewSwitch } from "./admin/TaskRecordView";
import EmployeeRecaps from "./EmployeeRecaps";
import { installEmployeeRecapsPreview, PREVIEW_TODAY, type EmployeeRecapsScenario } from "./employeeRecapsPreview";
import SidebarNav from "./SidebarNav";
import { PageFrame, PageHeader } from "./ui/PageFrame";

/** `?preview-recaps` renders the shipped Recaps page over scripted recaps.
 * `scenario=` picks a state and `recap=` opens one. */
export default function EmployeeRecapsPreview() {
  const params = new URLSearchParams(window.location.search);
  const [ready, setReady] = useState(false);
  const [recapId, setRecapId] = useState(params.get("recap"));
  useEffect(() => {
    const { uninstall } = installEmployeeRecapsPreview((params.get("scenario") ?? "dense") as EmployeeRecapsScenario);
    setReady(true);
    return uninstall;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one backend for the page's life
  return <div className="workspace preview-workspace paper-tasks">
    <SidebarNav activeView="tasks" onNavigate={() => undefined} onNewChat={() => undefined} />
    <PageFrame className="has-dock">
      <PageHeader title="Tasks & Recaps" profile={{ name: "Dana Whitfield", onOpen: () => undefined }} />
      <div className="task-record-tabs"><TaskRecordViewSwitch view="recaps" onChange={() => undefined} /></div>
      <div id="task-records" role="tabpanel" aria-labelledby="task-records-tab-recaps">
        {ready && <EmployeeRecaps date={PREVIEW_TODAY} recapId={recapId} onRecap={setRecapId} />}
      </div>
    </PageFrame>
  </div>;
}
