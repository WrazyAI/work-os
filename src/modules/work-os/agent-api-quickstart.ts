import {
  ADMIN_AGENT_API_BASE_URL,
  ADMIN_AGENT_API_TOKEN_ENV,
  ADMIN_AGENT_API_TOKEN_PREFIX,
  AGENT_API_BASE_URL,
  AGENT_API_SCOPES,
  AGENT_API_TOKEN_ENV,
  AGENT_API_TOKEN_PREFIX,
  type AgentApiRole,
} from "./agent-api-docs";
import { ADMIN_AGENT_API_SCOPES } from "./admin-agent-api-docs";

/** Deterministic synthetic identifiers. They are UUID-shaped so examples match
 * the schema, and clearly placeholders rather than customer records. */
export const AGENT_API_SAMPLE_IDS = {
  organization: "00000000-0000-4000-8000-000000000001",
  user: "00000000-0000-4000-8000-000000000002",
  person: "00000000-0000-4000-8000-000000000003",
  token: "00000000-0000-4000-8000-000000000004",
} as const;

export type QuickstartSampleId = "curl" | "node" | "python" | "response";

export type QuickstartSample = {
  id: QuickstartSampleId;
  label: string;
  language: "bash" | "javascript" | "python" | "json";
  code: string;
  hint: string;
};

export type AgentApiQuickstart = {
  endpoint: { method: "GET"; path: "/me" };
  samples: QuickstartSample[];
};

type WriteTokens = {
  tokenPrefix: string;
  envVar: string;
  baseUrl: string;
  scopes: string[];
  response: Record<string, unknown>;
};

function writeSamples(role: AgentApiRole): WriteTokens {
  if (role === "admin") {
    return {
      tokenPrefix: ADMIN_AGENT_API_TOKEN_PREFIX,
      envVar: ADMIN_AGENT_API_TOKEN_ENV,
      baseUrl: ADMIN_AGENT_API_BASE_URL,
      scopes: ADMIN_AGENT_API_SCOPES.filter((scope) => scope.default).map((scope) => scope.id),
      response: {
        organization_id: AGENT_API_SAMPLE_IDS.organization,
        user_id: AGENT_API_SAMPLE_IDS.user,
        role: "admin",
        person_id: AGENT_API_SAMPLE_IDS.person,
        token: {
          id: AGENT_API_SAMPLE_IDS.token,
          name: "Docs quickstart",
          prefix: `${ADMIN_AGENT_API_TOKEN_PREFIX}ab`,
          scopes: ADMIN_AGENT_API_SCOPES.filter((scope) => scope.default).map((scope) => scope.id),
          expires_at: "2030-01-01T00:00:00.000Z",
        },
      },
    };
  }
  const scopes = AGENT_API_SCOPES.filter((scope) => scope.default).map((scope) => scope.id);
  return {
    tokenPrefix: AGENT_API_TOKEN_PREFIX,
    envVar: AGENT_API_TOKEN_ENV,
    baseUrl: AGENT_API_BASE_URL,
    scopes,
    response: {
      organization_id: AGENT_API_SAMPLE_IDS.organization,
      person_id: AGENT_API_SAMPLE_IDS.person,
      token: {
        id: AGENT_API_SAMPLE_IDS.token,
        name: "Docs quickstart",
        prefix: `${AGENT_API_TOKEN_PREFIX}ab`,
        scopes,
        expires_at: "2030-01-01T00:00:00.000Z",
      },
    },
  };
}

function curlSample(baseUrl: string, envVar: string) {
  return `curl --fail-with-body \\
  -H "Authorization: Bearer $${envVar}" \\
  "${baseUrl}/me"`;
}

function nodeSample(baseUrl: string, envVar: string) {
  return `const token = process.env.${envVar};
if (!token) throw new Error("Set ${envVar} before running this script.");

async function main() {
  const response = await fetch("${baseUrl}/me", {
    headers: { Authorization: \`Bearer \${token}\` },
  });
  const body = await response.json();

  if (!response.ok) {
    throw new Error(\`\${response.status} \${body.code}: \${body.error}\`);
  }
  console.log(JSON.stringify(body, null, 2));
}

void main();`;
}

function pythonSample(baseUrl: string, envVar: string) {
  return `import json
import os
import sys
import urllib.error
import urllib.request

token = os.environ.get("${envVar}")
if not token:
    sys.exit("Set ${envVar} before running this script.")

request = urllib.request.Request(
    "${baseUrl}/me",
    headers={"Authorization": f"Bearer {token}"},
)
try:
    with urllib.request.urlopen(request) as response:
        print(json.dumps(json.load(response), indent=2))
except urllib.error.HTTPError as error:
    body = json.loads(error.read().decode("utf-8"))
    print(f"{error.code} {body['code']}: {body['error']}", file=sys.stderr)
    sys.exit(1)`;
}

/** Builds the role-specific GET /me quickstart. The same values feed the
 * landing page, both guides, and the regression tests. */
export function buildAgentQuickstart(role: AgentApiRole): AgentApiQuickstart {
  const data = writeSamples(role);
  return {
    endpoint: { method: "GET", path: "/me" },
    samples: [
      {
        id: "curl",
        label: "cURL",
        language: "bash",
        code: curlSample(data.baseUrl, data.envVar),
        hint: "Read only · No request sent",
      },
      {
        id: "node",
        label: "Node.js",
        language: "javascript",
        code: nodeSample(data.baseUrl, data.envVar),
        hint: "Read only · No request sent",
      },
      {
        id: "python",
        label: "Python",
        language: "python",
        code: pythonSample(data.baseUrl, data.envVar),
        hint: "Read only · No request sent",
      },
      {
        id: "response",
        label: "Response",
        language: "json",
        code: JSON.stringify(data.response, null, 2),
        hint: "Example response · Not a live result",
      },
    ],
  };
}
