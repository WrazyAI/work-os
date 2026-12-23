import type { AgentApiRole } from "../agent-api-docs";
import { AGENT_API_EVIDENCE_TYPE_LABELS } from "../agent-api-docs";
import { getAgentApiRoleModel } from "../agent-api-roles";
import styles from "./ManualDocs.module.css";

export function ScopeReference({ role }: { role: AgentApiRole }) {
  const model = getAgentApiRoleModel(role);
  return (
    <div className={styles.dataList}>
      {model.scopes.map((scope) => (
        <div key={scope.id} className={styles.dataRow}>
          <div className={styles.scopeHead}>
            <code>{scope.id}</code>
            <span className={scope.default ? styles.tagRequired : styles.tagOptional}>
              {scope.default ? "default" : "opt-in"}
            </span>
          </div>
          <div className={styles.dataBody}>
            {scope.label ? <h3>{scope.label}</h3> : null}
            {scope.grants ? <p>{scope.grants}</p> : null}
            {scope.purpose ? <p>{scope.purpose}</p> : null}
            {scope.limit ? <p className={styles.dataLimit}>{scope.limit}</p> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorReference({ role }: { role: AgentApiRole }) {
  const model = getAgentApiRoleModel(role);
  return (
    <div className={styles.tableWrap}>
      <table className={styles.dataTable}>
        <caption className={styles.srOnly}>
          Agent API error codes, HTTP status, and recovery action
        </caption>
        <thead>
          <tr>
            <th scope="col">Code</th>
            <th scope="col">Status</th>
            <th scope="col">What to do</th>
          </tr>
        </thead>
        <tbody>
          {model.errors.map((error) => (
            <tr key={`${error.status}-${error.code}`}>
              <th scope="row" data-label="Code"><code>{error.code}</code></th>
              <td data-label="Status"><span className={styles.statusCode}>{error.status}</span></td>
              <td data-label="What to do">{error.action}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function McpToolsReference({ role }: { role: AgentApiRole }) {
  const model = getAgentApiRoleModel(role);
  return (
    <div className={styles.dataList}>
      {model.mcpTools.map((tool) => (
        <div key={tool.name} className={styles.dataRow}>
          <div className={styles.scopeHead}>
            <code>{tool.name}</code>
            <span className={styles.scopeBadge}>{tool.scope}</span>
          </div>
          <div className={styles.dataBody}>
            <p>{tool.behavior ?? tool.purpose}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EvidenceTypes() {
  return (
    <ul className={styles.typeList}>
      {AGENT_API_EVIDENCE_TYPE_LABELS.map((label) => (
        <li key={label}><code>{label}</code></li>
      ))}
    </ul>
  );
}
