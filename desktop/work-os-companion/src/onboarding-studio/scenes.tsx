/** The app's own scenes with a sample page behind them, in a frame, and the
 *  simulated answers in front. */
import { useRef } from "react";
import { useFramed } from "../welcome/behind";
import Assembly2Scene from "../welcome/assembly2/Assembly2";
import Desk from "../welcome/desk/Desk";
import { SETUP_STEPS, initials, type Journey, type SetupStep } from "./journey";

const theme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function MyDay({ j, returning = false }: { j: Journey; returning?: boolean }) {
  const editing = SETUP_STEPS.includes(j.step as SetupStep), kept = useRef(j.form); if (!editing) kept.current = j.form;
  // Typing a new name would reload the page behind it with every letter.
  const { name } = returning && editing ? kept.current : j.form, wanted = returning || !editing && j.step !== "connect" || j.step === "privacy";
  const [behind, page] = useFramed("My Day, sample workspace", wanted ? `../my-day/?${new URLSearchParams({ "preview-state": j.onShift ? "active" : "pre-shift", theme: theme(), who: initials(name), name })}` : "about:blank");
  return <Assembly2Scene j={j} behind={behind} page={page} returning={returning} />;
}
export const Assembly2 = ({ j }: { j: Journey }) => <MyDay j={j} />;
/** For people who finished setting up long ago. */
export const Reveal = ({ j }: { j: Journey }) => <MyDay j={j} returning />;

/** For someone who opens on Administration. */
export function AdminReveal({ j }: { j: Journey }) {
  const query = new URLSearchParams({ "preview-admin": "", section: "overview", theme: theme() }), state = new URLSearchParams(location.search).get("queue");
  if (state) query.set("state", state);
  const [behind, page] = useFramed("Overview, sample workspace", `../overview/?${query}`);
  return <Desk j={j} behind={behind} page={page} />;
}
