import { redirect } from "next/navigation";
import { WORK_OS_PUBLIC_ORIGIN } from "@/modules/work-os/marketing/site";

/** Compatibility for the first published site URL. Old links follow the
 * public Work OS site to its dedicated subdomain. */
export default function LegacyWelcomePage() {
  redirect(`${WORK_OS_PUBLIC_ORIGIN}/`);
}
