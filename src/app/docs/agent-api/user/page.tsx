import type { Metadata } from "next";
import { AGENT_API_GUIDE_URL } from "@/modules/work-os/agent-api-docs";
import EmployeeGuide from "@/modules/work-os/agent-docs/EmployeeGuide";
import GuidePageLayout from "@/modules/work-os/agent-docs/GuidePageLayout";
import { getDocsSignedIn } from "@/modules/work-os/agent-docs/docs-session";

export const metadata: Metadata = {
  title: "Employee Agent API guide",
  description: "Authenticate and use the personal Work OS Agent API over REST and MCP: tokens, scopes, tasks, evidence, limits, and errors.",
  robots: { index: true, follow: true },
  alternates: { canonical: AGENT_API_GUIDE_URL },
};

export default async function EmployeeAgentApiDocsPage({
  searchParams,
}: {
  searchParams: Promise<{ operation?: string | string[] }>;
}) {
  const params = await searchParams;
  const operation = Array.isArray(params.operation) ? params.operation[0] : params.operation;
  const signedIn = await getDocsSignedIn();
  return (
    <GuidePageLayout role="employee" signedIn={signedIn}>
      <EmployeeGuide initialOperation={operation ?? null} />
    </GuidePageLayout>
  );
}
