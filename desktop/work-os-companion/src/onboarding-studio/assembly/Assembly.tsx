import type { Journey } from "../journey";
export default function Assembly({ j }: { j: Journey }) { return <p>{j.step}</p>; }
