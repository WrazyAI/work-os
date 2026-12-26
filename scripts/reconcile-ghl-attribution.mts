/**
 * Re-checks stored GoHighLevel records against the current credit rules for
 * every mapped account, for example after answered inbound calls began to count.
 *
 * It runs the same check as saving a mapping in the admin console. Idempotent:
 * a second run finds nothing to change. Dry run unless --apply is passed.
 *
 *   node --import tsx scripts/reconcile-ghl-attribution.mts --org <uuid> [--apply]
 */
import { getPool } from "@/lib/db/pool";
import { resolveGhlScope } from "@/lib/work-os-ghl-activity";
import { loadGhlIdentities, reconcileGhlAttribution } from "@/lib/work-os-ghl-store";

for (const file of [".env.local", ".env"]) {
  try { process.loadEnvFile(file); } catch { /* the process environment remains authoritative */ }
}

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const organizationId = args.includes("--org") ? args[args.indexOf("--org") + 1] : undefined;
if (!organizationId || organizationId.startsWith("--")) throw new Error("Pass --org <organization uuid>");

const scope = await resolveGhlScope(organizationId);
if (!scope) throw new Error("No active GoHighLevel connection for this organization");

console.log(`${apply ? "APPLY" : "DRY RUN"} on ${new URL(process.env.DATABASE_URL!).hostname}`);
const failed: string[] = [];
for (const identity of await loadGhlIdentities(scope)) {
  const groups = new Map<string, { records: number; first: string; last: string }>();
  // One account's failure must not block the accounts after it.
  try {
    const result = await reconcileGhlAttribution(scope, identity.externalId, {
      dryRun: !apply,
      onChange: ({ kind, action, status, occurredAt, from, to }) => {
        const key = `${kind} ${action} (${status ?? "no status"}): ${from} -> ${to}`;
        const group = groups.get(key) ?? { records: 0, first: occurredAt, last: occurredAt };
        group.records += 1;
        if (occurredAt < group.first) group.first = occurredAt;
        if (occurredAt > group.last) group.last = occurredAt;
        groups.set(key, group);
      },
    });
    console.log(`account ${identity.externalId}: credit ${result.attributed}, remove credit ${result.retracted}`);
    for (const [key, group] of groups) console.log(`  ${group.records} x ${key}, ${group.first.slice(0, 10)} to ${group.last.slice(0, 10)}`);
  } catch (error) {
    failed.push(identity.externalId);
    console.error(`account ${identity.externalId}: failed, ${error instanceof Error ? error.message : "unknown error"}`);
  }
}
if (!apply) console.log("Nothing was written. Pass --apply to write these changes.");
if (failed.length) {
  console.error(`${failed.length} account(s) failed: ${failed.join(", ")}. A rerun is safe.`);
  process.exitCode = 1;
}
await getPool().end();
