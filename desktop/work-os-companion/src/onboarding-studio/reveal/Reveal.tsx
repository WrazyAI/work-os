import Assembly2 from "../assembly2/Assembly2";
import type { Journey } from "../journey";

/**
 * The redesign reveal, for people who finished setting up long ago. The page they
 * know is a poster: Otto takes it down, and the blueprint from Assembly 2.0 is
 * behind it. Their answers are already in, so the board builds itself. They go
 * straight to My Day, or check the four parts first.
 */
export default function Reveal({ j }: { j: Journey }) { return <Assembly2 j={j} returning />; }
