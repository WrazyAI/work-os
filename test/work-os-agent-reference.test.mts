import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import test from "node:test";
import yaml from "js-yaml";
import {
  ADMIN_AGENT_API_GUIDE_PATH,
  ADMIN_AGENT_API_LLMS_URL,
  ADMIN_AGENT_API_MCP_URL,
  ADMIN_AGENT_API_OPENAPI_URL,
  ADMIN_AGENT_API_TOKEN_ENV,
  ADMIN_AGENT_API_TOKEN_PREFIX,
  AGENT_API_GUIDE_PATH,
  AGENT_API_LLMS_URL,
  AGENT_API_MCP_URL,
  AGENT_API_OPENAPI_URL,
  AGENT_API_TOKEN_ENV,
  AGENT_API_TOKEN_PREFIX,
} from "../src/modules/work-os/agent-api-docs.ts";
import {
  ADMIN_AGENT_API_ENDPOINTS,
  adminEndpointScopeLabel,
} from "../src/modules/work-os/admin-agent-api-docs.ts";
import { AGENT_API_ENDPOINTS } from "../src/modules/work-os/agent-api-docs.ts";
import { agentApiRoleFromParam, getAgentApiRoleModel } from "../src/modules/work-os/agent-api-roles.ts";
import { prepareAgentQuickstart, prepareAgentReference } from "../src/modules/work-os/agent-docs-data.ts";
import { buildAgentQuickstart } from "../src/modules/work-os/agent-api-quickstart.ts";
import {
  ADMIN_AGENT_API_REFERENCE,
  AGENT_API_REFERENCE,
} from "../src/modules/work-os/agent-api-reference.generated.ts";
import { buildReferenceModels, renderGenerated } from "../scripts/generate-agent-api-reference.mjs";

const root = new URL("../", import.meta.url);
const read = (file: string) => readFile(new URL(file, root), "utf8");
const SYNTHETIC_UUID = /^00000000-0000-4000-8000-0000000000\d\d$/;

test("the generated endpoint reference matches the checked-in OpenAPI contract", async () => {
  const generated = await read("src/modules/work-os/agent-api-reference.generated.ts");
  assert.equal(generated, renderGenerated(buildReferenceModels()), "Run node --import tsx scripts/generate-agent-api-reference.mjs");
  const employeeSpec = yaml.load(await read("docs/openapi/work-os-agent-v1.yaml")) as {
    paths: Record<string, Record<string, { "x-required-scope"?: string; "x-required-scope-any"?: string[] }>>;
  };
  const adminSpec = yaml.load(await read("docs/openapi/work-os-admin-agent-v1.yaml")) as typeof employeeSpec;
  const methods = new Set(["get", "post", "patch", "delete"]);
  for (const [name, operations, spec] of [
    ["employee", AGENT_API_REFERENCE, employeeSpec],
    ["admin", ADMIN_AGENT_API_REFERENCE, adminSpec],
  ] as const) {
    const fromSpec = Object.entries(spec.paths).flatMap(([path, item]) => (
      Object.entries(item)
        .filter(([method]) => methods.has(method))
        .map(([method, operation]) => `${method.toUpperCase()} ${path} ${operation["x-required-scope"] ?? "public"}`)
    )).sort();
    const fromReference = operations.map((operation) => `${operation.method} ${operation.path} ${operation.scope}`).sort();
    assert.deepEqual(fromReference, fromSpec, `${name} operations must match OpenAPI`);
  }
});

test("prepared operations follow the shared endpoint order and derive counts", () => {
  const employee = prepareAgentReference("employee");
  const admin = prepareAgentReference("admin");
  assert.equal(employee.length, AGENT_API_ENDPOINTS.length);
  assert.equal(admin.length, ADMIN_AGENT_API_ENDPOINTS.length);
  assert.deepEqual(employee.map((operation) => `${operation.method} ${operation.path}`), AGENT_API_ENDPOINTS.map((endpoint) => `${endpoint.method} ${endpoint.path}`));
  assert.deepEqual(admin.map((operation) => `${operation.method} ${operation.path}`), ADMIN_AGENT_API_ENDPOINTS.map((endpoint) => `${endpoint.method} ${endpoint.path}`));
  for (const [operations, endpoints, scopeLabel] of [
    [admin, ADMIN_AGENT_API_ENDPOINTS, (endpoint: (typeof ADMIN_AGENT_API_ENDPOINTS)[number]) => adminEndpointScopeLabel(endpoint)],
    [employee, AGENT_API_ENDPOINTS, (endpoint: (typeof AGENT_API_ENDPOINTS)[number]) => endpoint.scopeLabel],
  ] as const) {
    operations.forEach((operation, index) => {
      const endpoint = endpoints[index] as { purpose: string; scopeLabel?: string };
      assert.equal(operation.purpose, endpoint.purpose);
      assert.equal(operation.scopeLabel, scopeLabel(endpoint as never));
      assert.equal(operation.anchor, `endpoint-${operation.slug}`);
      assert.ok(operation.requestExampleText.length > 0);
      assert.ok(operation.requestExampleHtml.includes("hljs-"));
      if (operation.successExampleText) assert.ok(operation.successExampleHtml?.includes("hljs-"));
    });
  }
  assert.equal(new Set(employee.map((operation) => operation.slug)).size, employee.length);
  assert.equal(new Set(admin.map((operation) => operation.slug)).size, admin.length);
});

function resolveSchema(spec: Record<string, any>, schema: Record<string, any> | undefined): Record<string, any> | null {
  if (!schema) return null;
  if (typeof schema.$ref === "string" && schema.$ref.startsWith("#/")) {
    return resolveSchema(spec, schema.$ref.slice(2).split("/").reduce((node, key) => node?.[key], spec as any));
  }
  if (Array.isArray(schema.allOf)) {
    const merged: Record<string, any> = { type: "object", properties: {}, required: [] as string[] };
    for (const branch of schema.allOf) {
      const resolved = resolveSchema(spec, branch);
      if (!resolved) continue;
      Object.assign(merged.properties, resolved.properties ?? {});
      merged.required = [...new Set([...merged.required, ...(resolved.required ?? [])])];
      if (resolved.additionalProperties !== undefined) merged.additionalProperties = resolved.additionalProperties;
    }
    return merged;
  }
  return schema;
}

function validateObjectExample(spec: Record<string, any>, schema: Record<string, any> | null, value: unknown, label: string) {
  if (!schema || typeof value !== "object" || value === null || Array.isArray(value)) return;
  const resolved = resolveSchema(spec, schema);
  if (!resolved || resolved.type !== "object") return;
  const required = Array.isArray(resolved.required) ? resolved.required : [];
  for (const key of required) assert.ok(key in value, `${label} missing required response field ${key}`);
  const properties = resolved.properties ?? {};
  if (Object.keys(properties).length && resolved.additionalProperties !== true) {
    for (const key of Object.keys(value)) {
      assert.ok(key in properties, `${label} includes undocumented response field ${key}`);
    }
  }
}

test("endpoint examples are role-consistent and structurally valid", async () => {
  const specs: Record<"employee" | "admin", Record<string, any>> = {
    employee: yaml.load(await read("docs/openapi/work-os-agent-v1.yaml")) as Record<string, any>,
    admin: yaml.load(await read("docs/openapi/work-os-admin-agent-v1.yaml")) as Record<string, any>,
  };
  for (const [role, operations] of [
    ["employee", AGENT_API_REFERENCE],
    ["admin", ADMIN_AGENT_API_REFERENCE],
  ] as const) {
    const model = getAgentApiRoleModel(role);
    const otherEnv = role === "employee" ? ADMIN_AGENT_API_TOKEN_ENV : AGENT_API_TOKEN_ENV;
    const otherPrefix = role === "employee" ? ADMIN_AGENT_API_TOKEN_PREFIX : AGENT_API_TOKEN_PREFIX;
    const spec = specs[role];
    for (const operation of operations) {
      assert.ok(operation.requestExample.includes(model.baseUrl), `${operation.operationId} request uses the role base`);
      if (operation.auth === "bearer") {
        assert.ok(operation.requestExample.includes(`$${model.envVar}`), `${operation.operationId} request uses the role env`);
      }
      assert.equal(operation.requestExample.includes(otherEnv), false, `${operation.operationId} must not mix env vars`);
      if (operation.auth === "bearer") assert.ok(operation.requestExample.includes("Authorization: Bearer"), `${operation.operationId} requires authorization`);
      if (operation.write) assert.ok(operation.requestExample.includes("Idempotency-Key:"), `${operation.operationId} write shows a key`);
      assert.equal(/\{[A-Za-z]+\}/.test(operation.requestExample.split('"').at(-2) ?? ""), false, `${operation.operationId} leaves a path placeholder in the request URL`);
      if (operation.successExample) {
        assert.equal(operation.successExample.includes(otherPrefix), false, `${operation.operationId} response mixes token prefixes`);
        const example = JSON.parse(operation.successExample) as unknown;
        const operationNode = spec.paths[operation.path]?.[operation.method.toLowerCase()];
        assert.ok(operationNode, `${operation.operationId} exists in OpenAPI`);
        const success = Object.entries(operationNode.responses as Record<string, any>)
          .map(([status, response]) => ({ status, response: typeof response.$ref === "string" ? resolveSchema(spec, response) : response }))
          .find(({ status, response }) => /^2\d\d$/.test(status) && response?.content?.["application/json"]?.schema);
        if (success) {
          validateObjectExample(spec, success.response.content["application/json"].schema, example, `${role} ${operation.operationId}`);
        }
        const matches = operation.successExample.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [];
        for (const uuid of matches) assert.match(uuid, SYNTHETIC_UUID, `${operation.operationId} uses a synthetic UUID`);
      }
    }
  }
});

test("quickstart samples use the correct role credentials and valid syntax", () => {
  for (const role of ["employee", "admin"] as const) {
    const model = getAgentApiRoleModel(role);
    const quickstart = buildAgentQuickstart(role);
    assert.deepEqual(quickstart.samples.map((sample) => sample.id), ["curl", "node", "python", "response"]);
    const curl = quickstart.samples.find((sample) => sample.id === "curl")!;
    const node = quickstart.samples.find((sample) => sample.id === "node")!;
    const python = quickstart.samples.find((sample) => sample.id === "python")!;
    const response = quickstart.samples.find((sample) => sample.id === "response")!;
    for (const sample of [curl, node, python]) {
      assert.ok(sample.code.includes(model.baseUrl));
      assert.ok(sample.code.includes(model.envVar));
      assert.equal(sample.code.includes(role === "employee" ? ADMIN_AGENT_API_TOKEN_ENV : AGENT_API_TOKEN_ENV), false);
      assert.match(sample.hint, /Read only · No request sent/);
    }
    assert.match(response.hint, /Example response/);
    const parsed = JSON.parse(response.code) as Record<string, unknown>;
    assert.equal(typeof parsed.organization_id, "string");
    assert.match(String(parsed.organization_id), SYNTHETIC_UUID);
    const token = parsed.token as Record<string, unknown>;
    assert.equal(token.prefix, `${model.tokenPrefix}ab`);
    if (role === "employee") {
      assert.deepEqual(Object.keys(parsed).sort(), ["organization_id", "person_id", "token"]);
      assert.equal("user_id" in parsed, false);
    } else {
      assert.deepEqual(Object.keys(parsed).sort(), ["organization_id", "person_id", "role", "token", "user_id"]);
      assert.equal(parsed.role, "admin");
    }
    assert.doesNotThrow(() => new vm.Script(node.code), `${role} Node.js sample must parse`);
    const parsedPython = spawnSync("python3", ["-c", "import ast, sys; ast.parse(sys.stdin.read())"], { input: python.code, encoding: "utf8" });
    assert.equal(parsedPython.error, undefined, "python3 is required to validate the Python sample");
    assert.equal(parsedPython.status, 0, `${role} Python sample must parse: ${parsedPython.stderr}`);
    const prepared = prepareAgentQuickstart(role);
    assert.equal(prepared.samples.length, 4);
    for (const sample of prepared.samples) {
      assert.ok(sample.html.length > 0);
      assert.ok(sample.html.includes("hljs-"));
    }
  }
});

test("the two role models never share credentials or destinations", () => {
  const employee = getAgentApiRoleModel("employee");
  const admin = getAgentApiRoleModel("admin");
  assert.equal(employee.tokenPrefix, AGENT_API_TOKEN_PREFIX);
  assert.equal(admin.tokenPrefix, ADMIN_AGENT_API_TOKEN_PREFIX);
  assert.equal(employee.envVar, AGENT_API_TOKEN_ENV);
  assert.equal(admin.envVar, ADMIN_AGENT_API_TOKEN_ENV);
  assert.equal(employee.guidePath, AGENT_API_GUIDE_PATH);
  assert.equal(admin.guidePath, ADMIN_AGENT_API_GUIDE_PATH);
  assert.equal(employee.llmsUrl, AGENT_API_LLMS_URL);
  assert.equal(admin.llmsUrl, ADMIN_AGENT_API_LLMS_URL);
  assert.equal(employee.openapiUrl, AGENT_API_OPENAPI_URL);
  assert.equal(admin.openapiUrl, ADMIN_AGENT_API_OPENAPI_URL);
  assert.equal(employee.mcpUrl, AGENT_API_MCP_URL);
  assert.equal(admin.mcpUrl, ADMIN_AGENT_API_MCP_URL);
  assert.notEqual(employee.prompt, admin.prompt);
  assert.ok(employee.prompt.includes(employee.llmsUrl));
  assert.ok(admin.prompt.includes(admin.llmsUrl));
  assert.equal(employee.prompt.includes("admin"), false);
  assert.equal(admin.prompt.startsWith("Read the administrator agent instructions"), true);
  assert.equal(agentApiRoleFromParam("admin"), "admin");
  assert.equal(agentApiRoleFromParam("administrator"), "admin");
  assert.equal(agentApiRoleFromParam("employee"), "employee");
  assert.equal(agentApiRoleFromParam(undefined), "employee");
  assert.equal(employee.sections.some((section) => section.id === "preview-confirm"), false);
  assert.equal(admin.sections.some((section) => section.id === "preview-confirm"), true);
});

test("the setup prompt interaction keeps the prompt out of rendered markup", async () => {
  const source = await read("src/modules/work-os/agent-docs/CopyPrompt.tsx");
  assert.match(source, /AGENT_API_AGENT_PROMPT/);
  assert.match(source, /ADMIN_AGENT_API_AGENT_PROMPT/);
  assert.match(source, /navigator\.clipboard/);
  assert.match(source, /writeText\(prompt\)/);
  assert.match(source, /4000/);
  assert.match(source, /role="status"/);
  assert.match(source, /aria-live="polite"/);
  assert.match(source, /Clipboard access was blocked/);
  const markup = source.slice(source.lastIndexOf("\n  return ("));
  assert.doesNotMatch(markup, /PROMPTS\[|AGENT_API_AGENT_PROMPT|ADMIN_AGENT_API_AGENT_PROMPT/);
  assert.doesNotMatch(source, /<textarea|<dialog|<pre|<code/);
  assert.doesNotMatch(source, /showModal|prompt\.slice|title=\{prompt/);
  assert.match(markup, /✓ Copied/);
});

test("the landing page does not pass the prompt as a visible prop", async () => {
  const landing = await read("src/modules/work-os/agent-docs/AgentApiLanding.tsx");
  assert.match(landing, /<CopyPrompt key=\{role\} role=\{role\}/);
  assert.doesNotMatch(landing, /prompt=/);
  assert.doesNotMatch(landing, /\{model\.prompt\}/);
});
