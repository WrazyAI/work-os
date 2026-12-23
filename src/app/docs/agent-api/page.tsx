import type { Metadata } from "next";
import { AGENT_API_DOCS_ORIGIN, type AgentApiRole } from "@/modules/work-os/agent-api-docs";
import { agentApiRoleFromParam } from "@/modules/work-os/agent-api-roles";
import { prepareAgentQuickstart, prepareAgentReference, type PreparedAgentDocs } from "@/modules/work-os/agent-docs-data";
import AgentApiLanding from "@/modules/work-os/agent-docs/AgentApiLanding";
import { getDocsSignedIn } from "@/modules/work-os/agent-docs/docs-session";

export const metadata: Metadata = {
  title: "Agent API",
  description: "Connect an agent to Work OS with the Agent API: role-specific setup, REST and MCP endpoints, examples, permissions, and errors.",
  robots: { index: true, follow: true },
  alternates: { canonical: `${AGENT_API_DOCS_ORIGIN}/docs/agent-api` },
};

function prepareDocs(): Record<AgentApiRole, PreparedAgentDocs> {
  return {
    employee: {
      quickstart: prepareAgentQuickstart("employee"),
      operations: prepareAgentReference("employee"),
    },
    admin: {
      quickstart: prepareAgentQuickstart("admin"),
      operations: prepareAgentReference("admin"),
    },
  };
}

export default async function AgentApiDocsPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[]; operation?: string | string[] }>;
}) {
  const params = await searchParams;
  const role = agentApiRoleFromParam(Array.isArray(params.role) ? params.role[0] : params.role);
  const operation = Array.isArray(params.operation) ? params.operation[0] : params.operation;
  const signedIn = await getDocsSignedIn();
  const docs = prepareDocs();

  return (
    <AgentApiLanding
      signedIn={signedIn}
      initialRole={role}
      initialOperation={operation ?? null}
      docs={docs}
    />
  );
}
