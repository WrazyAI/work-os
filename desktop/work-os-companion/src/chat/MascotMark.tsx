import { MASCOT, type MascotCrop, type MascotPose, type MascotTone } from "../mascot";
import { cx } from "./cx";
import { useMascotRuntimeSnapshot } from "../mascotRuntimeStore";
import { useWinterSeason } from "../winter/season";
import type { MascotMode } from "../mascotTypes";

/** The agent's identity mark for chat surfaces. It renders the mascot from the
 * single `MASCOT` config, so a global mascot change propagates everywhere the
 * agent speaks without editing individual surfaces. */
export function MascotMark({ pose = MASCOT.chatPose, tone = "signal", crop = MASCOT.chatCrop, mode = "employee", className, live = false, animated = false, speaking = false }: { pose?: MascotPose; tone?: MascotTone; crop?: MascotCrop; mode?: MascotMode; className?: string; live?: boolean; /** Only the turn in flight moves; settled marks stay still. */ animated?: boolean; speaking?: boolean }) {
  const runtime = useMascotRuntimeSnapshot();
  const winter = useWinterSeason();
  const Mark = MASCOT.Mark;
  return (
    <span className={cx("chat-mascot-mark", className)} aria-hidden="true">
      <Mark pose={live && runtime ? runtime.pose : pose} tone={live && runtime ? runtime.tone : tone} crop={crop} mode={mode} winter={winter} live={animated || speaking} speaking={speaking} className="chat-mascot-art" ariaLabel={`${MASCOT.name}, ${MASCOT.role}`} />
    </span>
  );
}
