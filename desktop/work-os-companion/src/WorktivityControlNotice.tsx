import { Clock } from "lucide-react";
import { Button } from "./ui/Button";
import { Notice } from "./ui/Notice";
import type { WorktivityControlPhase } from "./worktivityControl";

export type WorktivityControlNoticeState =
  | { status: "starting"; phase: WorktivityControlPhase }
  | { status: "pending"; message: string };

const phaseMessage: Record<WorktivityControlPhase, string> = {
  preflight: "Checking current Worktivity attendance…",
  desktop: "Preparing Worktivity; it will open or restart if needed…",
  confirm: "Waiting for Worktivity to confirm the change…",
};

export function WorktivityControlNotice({ state, busy = false, onCheckStatus }: {
  state: WorktivityControlNoticeState;
  busy?: boolean;
  onCheckStatus?: () => void;
}) {
  if (state.status === "starting") return <Notice icon={Clock} busy>{phaseMessage[state.phase]}</Notice>;
  return <Notice icon={Clock} action={<Button kind="secondary" disabled={busy || !onCheckStatus} onClick={onCheckStatus}>Check Worktivity status</Button>}>{state.message}</Notice>;
}
