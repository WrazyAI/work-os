import { useEffect, useMemo, useState, type RefObject } from "react";
import type { OnboardingData } from "../types";
import { isReduced, type Behind } from "./behind";
import { usePageBehind } from "./usePageBehind";
import Assembly2 from "./assembly2/Assembly2";
import Desk from "./desk/Desk";
import type { Welcome } from "./launch";
import type { AttendanceState, Journey } from "./setup";
import { useSetupCheck, type SetupStore } from "./useSetupCheck";

/**
 * The redesign, shown once to someone who knew the old look, over the page they
 * just opened. That page is running underneath the whole time; it is only kept
 * from being used, and it is the page that is there when this goes.
 */
export default function RedesignWelcome({ which, page, employee, onDrawn, onSeen, onEnd }: {
  which: Welcome;
  page: RefObject<HTMLElement | null>;
  employee: { data: OnboardingData; workspaceName: string; attendance: AttendanceState; store: SetupStore; suggest?: Journey["suggest"] } | null;
  /** The old page is on screen, or won't be: nothing needs to cover this any more. */
  onDrawn: () => void;
  onSeen: () => void;
  onEnd: () => void;
}) {
  const [behind, end] = usePageBehind(page, onEnd);
  useEffect(() => { if (which === "employee" && !employee) onEnd(); }, [employee, onEnd, which]);

  if (which === "admin") return <Overview behind={behind} onDrawn={onDrawn} onSeen={onSeen} onEnd={end} />;
  return employee && <MyDay behind={behind} {...employee} onDrawn={onDrawn} onSeen={onSeen} onEnd={end} />;
}

function Overview({ behind, onDrawn, onSeen, onEnd }: { behind: Behind; onDrawn: () => void; onSeen: () => void; onEnd: () => void }) {
  const [step, move] = useState<"connect" | "ready" | "myday">("connect");
  const j = useMemo(() => ({ step, move, problem: null }), [step]);
  return <Desk j={j} behind={behind} onDrawn={onDrawn} onSeen={onSeen} onEnd={onEnd} />;
}

function MyDay({ behind, onDrawn, onSeen, onEnd, ...person }: { behind: Behind; onDrawn: () => void; onSeen: () => void; onEnd: () => void; data: OnboardingData; workspaceName: string; attendance: AttendanceState; store: SetupStore; suggest?: Journey["suggest"] }) {
  const j = useSetupCheck({ ...person, reduced: isReduced() });
  return <Assembly2 j={j} behind={behind} returning onDrawn={onDrawn} onSeen={onSeen} onEnd={onEnd} />;
}
