import { ArrowUpRight } from "lucide-react";
import { forwardRef } from "react";
import { MASCOT } from "../mascot";
import { MascotMark } from "./MascotMark";

export type ConversationLauncherMode = "progress" | "agenda";

const launcherTitle = (mode: ConversationLauncherMode, required: boolean) =>
  required ? "Update due" : mode === "agenda" ? "Add a task" : "Share an update";

/** What the launcher says and shows. The first-run and redesign scenes draw it
 * too, so it is one component and they cannot fall behind it. */
export function LauncherFace({ mode, required = false }: { mode: ConversationLauncherMode; required?: boolean }) {
  const title = launcherTitle(mode, required);
  const detail = required
    ? `Tell ${MASCOT.name} what changed`
    : mode === "agenda"
      ? `Chat with ${MASCOT.name} about it`
      : `${MASCOT.name} is ready when you are`;

  return (
    <>
      <span className="conversation-launcher-mark" aria-hidden="true">
        <MascotMark pose={required ? "alert" : mode === "agenda" ? MASCOT.idlePose : MASCOT.chatPose} />
      </span>
      <span className="conversation-launcher-copy">
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <span className="conversation-launcher-action" aria-hidden="true">
        <ArrowUpRight size={16} strokeWidth={2.2} />
      </span>
    </>
  );
}

/**
 * The quiet, collapsed entry point for the in-app assistant. The launcher is
 * intentionally not a miniature composer: it gives the page back its task
 * space and lets the conversation surface own the interaction once opened.
 */
export const ConversationLauncher = forwardRef<HTMLButtonElement, {
  mode: ConversationLauncherMode;
  required?: boolean;
  onOpen: () => void;
}>(({ mode, required = false, onOpen }, ref) => {
  return (
    <button
      ref={ref}
      type="button"
      className={`conversation-launcher${mode === "agenda" ? " is-agenda" : ""}${required ? " is-required" : ""}`}
      // A small window shows the face alone, so the words live here too.
      title={launcherTitle(mode, required)}
      aria-label={`${required ? "Update due. " : ""}Open ${MASCOT.name} ${mode === "agenda" ? "task planner" : "update composer"}`}
      aria-expanded="false"
      aria-controls="conversation-panel"
      data-conversation-launcher
      onClick={onOpen}
    >
      <LauncherFace mode={mode} required={required} />
    </button>
  );
});

ConversationLauncher.displayName = "ConversationLauncher";
