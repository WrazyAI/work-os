import { highlightCode } from "./code-highlight";
import { buildAgentQuickstart } from "./agent-api-quickstart";
import type { AgentApiRole } from "./agent-api-docs";
import type {
  AgentApiPreparedOperation,
  AgentApiPreparedQuickstart,
  AgentApiOperationReference,
} from "./agent-api-reference-types";
import { getAgentApiRoleModel } from "./agent-api-roles";
import {
  ADMIN_AGENT_API_REFERENCE,
  AGENT_API_REFERENCE,
} from "./agent-api-reference.generated";

function slugFor(method: string, pathTemplate: string) {
  const suffix = pathTemplate
    .split("/")
    .filter(Boolean)
    .map((part) => part.replace(/[{}]/g, "").replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase())
    .join("-");
  return `${method.toLowerCase()}-${suffix}`;
}

/** Server-side preparation: pre-highlight every static example and order the
 * OpenAPI-derived operations to match the shared documentation catalogue. */
export function prepareAgentReference(role: AgentApiRole): AgentApiPreparedOperation[] {
  const roleModel = getAgentApiRoleModel(role);
  const order = new Map(
    roleModel.endpoints.map((endpoint, index) => [`${endpoint.method} ${endpoint.path}`, index]),
  );
  const catalogue = new Map(
    roleModel.endpoints.map((endpoint) => [`${endpoint.method} ${endpoint.path}`, endpoint]),
  );
  const source: AgentApiOperationReference[] = role === "admin" ? ADMIN_AGENT_API_REFERENCE : AGENT_API_REFERENCE;
  return source
    .slice()
    .sort((left, right) => {
      const a = order.get(`${left.method} ${left.path}`) ?? Number.MAX_SAFE_INTEGER;
      const b = order.get(`${right.method} ${right.path}`) ?? Number.MAX_SAFE_INTEGER;
      return a - b || `${left.method} ${left.path}`.localeCompare(`${right.method} ${right.path}`);
    })
    .map((operation) => {
      const slug = slugFor(operation.method, operation.path);
      const documented = catalogue.get(`${operation.method} ${operation.path}`);
      const { requestExample, successExample, ...rest } = operation;
      return {
        ...rest,
        slug,
        anchor: `endpoint-${slug}`,
        purpose: documented?.purpose ?? operation.summary,
        note: documented?.note,
        scopeLabel: documented?.scopeLabel ?? operation.scope,
        requestExampleText: requestExample,
        requestExampleHtml: highlightCode(requestExample, "bash"),
        successExampleText: successExample,
        successExampleHtml: successExample ? highlightCode(successExample, "json") : null,
      };
    });
}

export function prepareAgentQuickstart(role: AgentApiRole): AgentApiPreparedQuickstart {
  const quickstart = buildAgentQuickstart(role);
  return {
    endpoint: quickstart.endpoint,
    samples: quickstart.samples.map((sample) => ({
      id: sample.id,
      label: sample.label,
      language: sample.language,
      hint: sample.hint,
      text: sample.code,
      html: highlightCode(sample.code, sample.language),
    })),
  };
}

export type PreparedAgentDocs = {
  quickstart: AgentApiPreparedQuickstart;
  operations: AgentApiPreparedOperation[];
};
