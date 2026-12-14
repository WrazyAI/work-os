import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGhlClient } from "@/lib/work-os-ghl-client";
import { normalizeGhlUserOptions } from "@/lib/work-os-ghl-identity";
import { createPostgresGhlReferenceStore } from "@/lib/work-os-ghl-reference-store";
import { loadGhlCredential } from "@/lib/work-os-ghl-store";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";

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
    const { data: connection, error } = await createAdminClient()
      .from("work_provider_connections")
      .select("id,external_workspace_id,active")
      .eq("organization_id", auth.access.organizationId)
      .eq("provider", "ghl")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`load GHL connection: ${error.message}`);
    if (!connection || connection.active === false) {
      return NextResponse.json({ users: [] }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
    }
    const scope = {
      organizationId: auth.access.organizationId,
      connectionId: String(connection.id),
      locationId: String(connection.external_workspace_id),
    };
    const client = createGhlClient({ scope, token: await loadGhlCredential(scope) });
    let companyId = "";
    try {
      const locations = await createPostgresGhlReferenceStore().loadMap(scope, "location");
      for (const data of locations.values()) {
        if (typeof data.companyId === "string" && data.companyId.trim()) {
          companyId = data.companyId.trim();
          break;
        }
      }
    } catch {
      companyId = "";
    }
    if (!companyId) {
      const location = await client.read({ path: `/locations/${encodeURIComponent(scope.locationId)}` });
      const row = (location && typeof location === "object" ? location : {}) as Record<string, unknown>;
      const nested = row.location && typeof row.location === "object" ? row.location as Record<string, unknown> : row;
      companyId = typeof nested.companyId === "string" ? nested.companyId.trim() : "";
    }
    const body = await client.read({
      path: "/users/search",
      query: { companyId: companyId || undefined, locationId: scope.locationId, limit: 100 },
    });
    return NextResponse.json(
      { users: normalizeGhlUserOptions(body) },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
