import {
  ADMIN_AGENT_API_AGENT_PROMPT,
  ADMIN_AGENT_API_BASE_URL,
  ADMIN_AGENT_API_GUIDE_PATH,
  ADMIN_AGENT_API_GUIDE_URL,
  ADMIN_AGENT_API_LLMS_PATH,
  ADMIN_AGENT_API_LLMS_URL,
  ADMIN_AGENT_API_MCP_URL,
  ADMIN_AGENT_API_OPENAPI_URL,
  ADMIN_AGENT_API_SETTINGS_PATH,
  ADMIN_AGENT_API_TOKEN_ENV,
  ADMIN_AGENT_API_TOKEN_PREFIX,
  AGENT_API_AGENT_PROMPT,
  AGENT_API_BASE_URL,
  AGENT_API_DOCS_PATH,
  AGENT_API_ENDPOINTS,
  AGENT_API_ERRORS,
  AGENT_API_GUIDE_PATH,
  AGENT_API_GUIDE_URL,
  AGENT_API_LLMS_PATH,
  AGENT_API_LLMS_URL,
  AGENT_API_MCP_TOOLS,
  AGENT_API_MCP_URL,
  AGENT_API_OPENAPI_URL,
  AGENT_API_SCOPES,
  AGENT_API_SECTIONS,
  AGENT_API_TOKEN_ENV,
  AGENT_API_TOKEN_ENV_LEGACY,
  AGENT_API_TOKEN_PREFIX,
  AGENT_API_TOKEN_SETTINGS_PATH,
  AGENT_API_VERSION,
  type AgentApiGuideSection,
  type AgentApiRole,
} from "./agent-api-docs";
import {
  ADMIN_AGENT_API_ENDPOINTS,
  ADMIN_AGENT_API_ERRORS,
  ADMIN_AGENT_API_MCP_TOOLS,
  ADMIN_AGENT_API_SECTIONS,
  ADMIN_AGENT_API_SCOPES,
  adminEndpointScopeLabel,
} from "./admin-agent-api-docs";

export type AgentApiRoleSettings =
  | { kind: "employee-link"; href: string; label: string }
  | { kind: "admin-view-form"; next: string; label: string };

export type AgentApiRoleEndpoint = {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  scopeLabel: string;
  purpose: string;
  note?: string;
};

export type AgentApiRoleModel = {
  role: AgentApiRole;
  roleLabel: string;
  guideLabel: string;
  guidePath: string;
  guideUrl: string;
  llmsPath: string;
  llmsUrl: string;
  openapiUrl: string;
  baseUrl: string;
  mcpUrl: string;
  tokenPrefix: string;
  envVar: string;
  legacyEnvVar: string | null;
  prompt: string;
  boundary: string;
  eyebrow: string;
  title: string;
  lede: string;
  settings: AgentApiRoleSettings;
  setupSteps: Array<{ title: string; body: string }>;
  scopes: ReadonlyArray<{
    id: string;
    label?: string;
    grants?: string;
    limit?: string;
    purpose?: string;
    default: boolean;
  }>;
  endpoints: readonly AgentApiRoleEndpoint[];
  errors: ReadonlyArray<{ status: number; code: string; action: string }>;
  mcpTools: ReadonlyArray<{ name: string; scope: string; behavior?: string; purpose?: string }>;
  sections: readonly AgentApiGuideSection[];
  version: string;
};

const EMPLOYEE_MODEL: AgentApiRoleModel = {
  role: "employee",
  roleLabel: "Employee",
  guideLabel: "Employee guide",
  guidePath: AGENT_API_GUIDE_PATH,
  guideUrl: AGENT_API_GUIDE_URL,
  llmsPath: AGENT_API_LLMS_PATH,
  llmsUrl: AGENT_API_LLMS_URL,
  openapiUrl: AGENT_API_OPENAPI_URL,
  baseUrl: AGENT_API_BASE_URL,
  mcpUrl: AGENT_API_MCP_URL,
  tokenPrefix: AGENT_API_TOKEN_PREFIX,
  envVar: AGENT_API_TOKEN_ENV,
  legacyEnvVar: AGENT_API_TOKEN_ENV_LEGACY,
  prompt: AGENT_API_AGENT_PROMPT,
  boundary:
    "Work as one employee. Read assigned work, log progress, and attach evidence within the token’s scopes.",
  eyebrow: "Work OS / Agent API / Employee",
  title: "Employee guide",
  lede: "Authenticate as one employee and work with tasks, progress, evidence, and MCP through a scoped REST surface.",
  settings: {
    kind: "employee-link",
    href: AGENT_API_TOKEN_SETTINGS_PATH,
    label: "Open Agent access",
  },
  setupSteps: [
    {
      title: `Create a ${AGENT_API_TOKEN_PREFIX} token`,
      body: "Open Settings → Agent access and choose the scopes your agent needs.",
    },
    {
      title: `Set ${AGENT_API_TOKEN_ENV}`,
      body: `Keep the secret in your environment. ${AGENT_API_TOKEN_ENV_LEGACY} is a legacy alias for existing scripts.`,
    },
    {
      title: "Call GET /me",
      body: "Verify the workspace, person, scopes, and expiry before the first task call.",
    },
  ],
  scopes: AGENT_API_SCOPES,
  endpoints: AGENT_API_ENDPOINTS.map((endpoint) => ({
    method: endpoint.method,
    path: endpoint.path,
    scopeLabel: endpoint.scopeLabel,
    purpose: endpoint.purpose,
    note: endpoint.note,
  })),
  errors: AGENT_API_ERRORS,
  mcpTools: AGENT_API_MCP_TOOLS.map((tool) => ({
    name: tool.name,
    scope: tool.scope,
    behavior: tool.behavior,
  })),
  sections: AGENT_API_SECTIONS,
  version: AGENT_API_VERSION,
};

const ADMIN_MODEL: AgentApiRoleModel = {
  role: "admin",
  roleLabel: "Administrator",
  guideLabel: "Administrator guide",
  guidePath: ADMIN_AGENT_API_GUIDE_PATH,
  guideUrl: ADMIN_AGENT_API_GUIDE_URL,
  llmsPath: ADMIN_AGENT_API_LLMS_PATH,
  llmsUrl: ADMIN_AGENT_API_LLMS_URL,
  openapiUrl: ADMIN_AGENT_API_OPENAPI_URL,
  baseUrl: ADMIN_AGENT_API_BASE_URL,
  mcpUrl: ADMIN_AGENT_API_MCP_URL,
  tokenPrefix: ADMIN_AGENT_API_TOKEN_PREFIX,
  envVar: ADMIN_AGENT_API_TOKEN_ENV,
  legacyEnvVar: null,
  prompt: ADMIN_AGENT_API_AGENT_PROMPT,
  boundary:
    "Organization access depends on scopes. Task changes and report decisions require confirmation. Progress notes and evidence post immediately.",
  eyebrow: "Work OS / Agent API / Administrator",
  title: "Administrator guide",
  lede: "Read across your organization and preview consequential changes before an administrator explicitly approves them.",
  settings: {
    kind: "admin-view-form",
    next: ADMIN_AGENT_API_SETTINGS_PATH,
    label: "Open Administration settings",
  },
  setupSteps: [
    {
      title: `Create a ${ADMIN_AGENT_API_TOKEN_PREFIX} token`,
      body: "Open Administration → Settings → Agent access. Admin agent API and Employee companion must be enabled.",
    },
    {
      title: `Set ${ADMIN_AGENT_API_TOKEN_ENV}`,
      body: "Store the secret outside source code, logs, and chat messages.",
    },
    {
      title: "Call GET /me",
      body: "Verify the organization, administrator identity, person mapping, scopes, and expiry.",
    },
  ],
  scopes: ADMIN_AGENT_API_SCOPES.map((scope) => ({
    id: scope.id,
    purpose: scope.purpose,
    default: scope.default,
  })),
  endpoints: ADMIN_AGENT_API_ENDPOINTS.map((endpoint) => ({
    method: endpoint.method,
    path: endpoint.path,
    scopeLabel: adminEndpointScopeLabel(endpoint),
    purpose: endpoint.purpose,
  })),
  errors: ADMIN_AGENT_API_ERRORS,
  mcpTools: ADMIN_AGENT_API_MCP_TOOLS.map((tool) => ({
    name: tool.name,
    scope: tool.scope,
    purpose: tool.purpose,
  })),
  sections: ADMIN_AGENT_API_SECTIONS,
  version: AGENT_API_VERSION,
};

export const AGENT_API_ROLES: readonly AgentApiRole[] = ["employee", "admin"] as const;

export function isAgentApiRole(value: unknown): value is AgentApiRole {
  return value === "employee" || value === "admin";
}

export function agentApiRoleFromParam(value: unknown): AgentApiRole {
  return value === "admin" || value === "administrator" ? "admin" : "employee";
}

export function getAgentApiRoleModel(role: AgentApiRole): AgentApiRoleModel {
  return role === "admin" ? ADMIN_MODEL : EMPLOYEE_MODEL;
}

export function agentApiDocsLandingHref(role: AgentApiRole): string {
  return role === "admin" ? `${AGENT_API_DOCS_PATH}?role=admin` : AGENT_API_DOCS_PATH;
}
