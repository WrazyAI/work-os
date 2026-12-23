import { redirect } from "next/navigation";
import { WORK_OS_PUBLIC_ORIGIN } from "@/modules/work-os/marketing/site";

/** Compatibility for the first published downloads URL. */
export default function LegacyDownloadsPage() {
  redirect(`${WORK_OS_PUBLIC_ORIGIN}/downloads`);
}
