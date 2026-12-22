import { redirect } from "next/navigation";
import { WORK_OS_PUBLIC_ORIGIN } from "@/modules/work-os/marketing/site";

/** Compatibility for the first published tutorial library URL. */
export default function LegacyTutorialsPage() {
  redirect(`${WORK_OS_PUBLIC_ORIGIN}/tutorials`);
}
