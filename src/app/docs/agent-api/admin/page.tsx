import type { Metadata } from "next";
import { ADMIN_AGENT_API_GUIDE_URL } from "@/modules/work-os/agent-api-docs";
import AdminGuide from "@/modules/work-os/agent-docs/AdminGuide";
import GuidePageLayout from "@/modules/work-os/agent-docs/GuidePageLayout";
import { getDocsSignedIn } from "@/modules/work-os/agent-docs/docs-session";

export const metadata: Metadata = {
  title: "Administrator Agent API guide",
  description: "Connect an agent to Work OS Administration with organization-scoped reads and explicit confirmation for consequential changes.",
  robots: { index: true, follow: true },
  alternates: { canonical: ADMIN_AGENT_API_GUIDE_URL },
};

export default async function AdminAgentApiDocsPage({
  searchParams,
}: {
  searchParams: Promise<{ operation?: string | string[] }>;
}) {
  const params = await searchParams;
  const operation = Array.isArray(params.operation) ? params.operation[0] : params.operation;
  const signedIn = await getDocsSignedIn();
  return (
    <GuidePageLayout role="admin" signedIn={signedIn}>
      <AdminGuide initialOperation={operation ?? null} />
    </GuidePageLayout>
  );
}
