import { useCallback, useEffect, useMemo, useState, type RefObject } from "react";
import type { OnboardingData } from "../types";
import { isReduced, live, type Behind } from "./behind";
import Assembly2 from "./assembly2/Assembly2";
import Desk from "./desk/Desk";
import type { Welcome } from "./launch";
import type { AttendanceState, StepId } from "./setup";
import { useSetupCheck, type SetupStore } from "./useSetupCheck";

/**
 * The redesign, shown once to someone who knew the old look, over the page they
 * just opened. That page is running underneath the whole time; it is only kept
 * from being used, and it is the page that is there when this goes.
 */
export default function RedesignWelcome({ which, page, employee, onSeen, onEnd }: {
  which: Welcome;
  page: RefObject<HTMLElement | null>;
  employee: { data: OnboardingData; workspaceName: string; attendance: AttendanceState; store: SetupStore } | null;
  onSeen: () => void;
  onEnd: () => void;
}) {
  const behind = useMemo(() => live(() => page.current, {
    shown: () => !document.querySelector(".boot-overlay"),
    // Where a skip link would land: the top of the page, ready to be read or tabbed from.
    focus: () => { const main = page.current?.querySelector<HTMLElement>("#work-os-main, h1"); if (main) { if (!main.hasAttribute("tabindex")) main.tabIndex = -1; main.focus({ preventScroll: true }); } },
  }), [page]);
  useEffect(() => {
    const node = page.current; if (!node) return;
    node.inert = true;
    return () => { node.inert = false; };
  }, [page]);
  const end = useCallback(() => { if (page.current) page.current.inert = false; behind.focus(); onEnd(); }, [behind, onEnd, page]);
  useEffect(() => { if (which === "employee" && !employee) onEnd(); }, [employee, onEnd, which]);

  if (which === "admin") return <Overview behind={behind} onSeen={onSeen} onEnd={end} />;
  return employee && <MyDay behind={behind} {...employee} onSeen={onSeen} onEnd={end} />;
}

function Overview({ behind, onSeen, onEnd }: { behind: Behind; onSeen: () => void; onEnd: () => void }) {
  const [step, move] = useState<StepId>("connect");
  const j = useMemo(() => ({ step, move, problem: null }), [step]);
  return <Desk j={j} behind={behind} onSeen={onSeen} onEnd={onEnd} />;
}

function MyDay({ behind, onSeen, onEnd, ...person }: { behind: Behind; onSeen: () => void; onEnd: () => void; data: OnboardingData; workspaceName: string; attendance: AttendanceState; store: SetupStore }) {
  const j = useSetupCheck({ ...person, reduced: isReduced() });
  return <Assembly2 j={j} behind={behind} returning onSeen={onSeen} onEnd={onEnd} />;
}
