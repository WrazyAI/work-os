import { redirect } from "next/navigation";
import { WORK_OS_PUBLIC_ORIGIN } from "@/modules/work-os/marketing/site";

/** Compatibility for the first published tutorial lesson URLs. */
export default async function LegacyTutorialPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`${WORK_OS_PUBLIC_ORIGIN}/tutorials/${encodeURIComponent(slug)}`);
}
