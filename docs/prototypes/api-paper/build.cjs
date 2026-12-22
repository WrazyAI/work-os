// From the repo root: node --import tsx docs/prototypes/api-paper/build.cjs /tmp/agent-docs
const fs = require("node:fs");
const path = require("node:path");
const api = require("../../../src/modules/work-os/agent-api-docs.ts");
const admin = require("../../../src/modules/work-os/admin-agent-api-docs.ts");
const destination = process.argv[2];
const models = ["AGENT_API_", "ADMIN_AGENT_API_"].map((prefix, i) => ({
  role: i ? "Administrator" : "Employee",
  token: api[prefix + "TOKEN_PREFIX"],
  env: i ? "WORK_OS_ADMIN_API_TOKEN" : "WORK_OS_API_TOKEN",
  base: api[prefix + "BASE_URL"],
  guide: api[prefix + "GUIDE_URL"],
  spec: api[prefix + "OPENAPI_URL"],
  llms: api[prefix + "LLMS_URL"],
  prompt: api[prefix + "AGENT_PROMPT"],
  mcp: api[prefix + "MCP_URL"],
  ops: (i ? admin.ADMIN_AGENT_API_ENDPOINTS : api.AGENT_API_ENDPOINTS).map(
    (e) => ({
      ...e,
      scope: i ? admin.adminEndpointScopeLabel(e) : e.scopeLabel,
    }),
  ),
}));
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
const font = fs
  .readFileSync(
    path.join(__dirname, "../../../public/fonts/InterVariable.woff2"),
  )
  .toString("base64");
const html = read("template.html")
  .replace("/*styles*/", () => read("style.css").replace("FONT_DATA", font))
  .replace(
    "/*script*/",
    () =>
      "const models=" +
      JSON.stringify(models).replaceAll("<", "\\u003c") +
      ";\n" +
      read("app.js"),
  );
fs.mkdirSync(destination, { recursive: true });
fs.writeFileSync(path.join(destination, "AgentDocs.html"), html);
