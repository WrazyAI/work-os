import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { readProfileAvatar, updateWorkOsProfile } from "@/lib/work-os-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function access(req: Request) {
  return requireWorkOsAccess({
    organizationId: req.headers.get("x-work-os-organization-id"),
    authorization: req.headers.get("authorization"),
    requirePerson: true,
    feature: "employee_companion",
  });
}

export async function GET(req: Request) {
  try {
    const auth = await access(req);
    if (auth.response) return auth.response;
    const photo = await readProfileAvatar(auth.access.ctx.user.id);
    if (!photo) return NextResponse.json({ error: "avatar not found" }, { status: 404 });
    return new Response(photo, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await access(req);
    if (auth.response) return auth.response;
    return NextResponse.json(await updateWorkOsProfile(auth.access, { removeAvatar: true }));
  } catch (error) {
    return jsonError(error);
  }
}
