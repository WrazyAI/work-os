import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPool } from "@/lib/db/pool";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { summarizeGhlActors } from "@/lib/work-os-ghl-identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      authorization: req.headers.get("authorization"),
      organizationId: req.headers.get("x-work-os-organization-id"),
      roles: ["admin"],
    });
    if (auth.response) return auth.response;
    const supabase = createAdminClient();
    const { data: connection, error: connectionError } = await supabase
      .from("work_provider_connections")
      .select("id,external_workspace_id,active")
      .eq("organization_id", auth.access.organizationId)
      .eq("provider", "ghl")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (connectionError) throw new Error(`load GHL connection: ${connectionError.message}`);
    if (!connection) {
      return NextResponse.json({ actors: [] }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
    }
    const rows = await getPool().query(
      `select metadata->'ghl'->>'actorId' as actor_id,
              metadata->'ghl'->>'relation' as relation,
              count(*)::int as events,
              max(occurred_at) as last_seen,
              (array_agg(distinct title order by title))[1:3] as titles
         from work_evidence_events
        where organization_id = $1 and provider = 'ghl'
          and correction_status <> 'retracted'
          and metadata->'ghl'->>'connectionId' = $2
          and metadata->'ghl'->>'actorId' is not null
        group by 1,2
        order by last_seen desc
        limit 200`,
      [auth.access.organizationId, String(connection.id)],
    );
    const { data: accounts, error: accountError } = await supabase
      .from("work_source_accounts")
      .select("external_account_id,person_id,verified")
      .eq("organization_id", auth.access.organizationId)
      .eq("provider", "ghl");
    if (accountError) throw new Error(`load GHL accounts: ${accountError.message}`);
    const actorRows = (rows.rows as Array<Record<string, unknown>>).map((row) => ({
      actor_id: row.actor_id == null ? null : String(row.actor_id),
      events: Number(row.events ?? 0),
      last_seen: row.last_seen ? new Date(String(row.last_seen)).toISOString() : new Date(0).toISOString(),
      relation: String(row.relation ?? "unknown"),
      titles: Array.isArray((row as { titles?: unknown }).titles)
        ? ((row as { titles: unknown[] }).titles).map(String)
        : [],
    }));
    const accountRows = ((accounts ?? []) as Array<Record<string, unknown>>).map((row) => ({
      external_account_id: String(row.external_account_id ?? ""),
      person_id: row.person_id ? String(row.person_id) : null,
      verified: row.verified === true,
    }));
    return NextResponse.json(
      { actors: summarizeGhlActors(actorRows, accountRows) },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
