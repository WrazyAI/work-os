import type { Journey } from "../journey";
export default function Arrival({ j }: { j: Journey }) { return <p>{j.step}</p>; }
