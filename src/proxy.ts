// Auth gate for the whole platform (Next.js 16 Proxy, formerly middleware).
// No valid Better Auth session → redirect to /login. The proxy only checks for
// the session cookie's presence (cheap, no network) — authoritative session
// validation happens in requireUser()/requireUserProfile() on routes.
// See WEB-PLATFORM-SPEC.md §6 and docs/NEON-MIGRATION-PLAN.md.
import { NextResponse, type NextRequest } from "next/server";
import {
  isWorkOsSitePath,
  publicSitePathForLegacyAppPath,
  publicSiteRewriteTarget,
  PUBLIC_SITE_LOST,
  WORK_OS_APP_HOSTS,
  WORK_OS_APP_ORIGIN,
  WORK_OS_PUBLIC_HOSTS,
  WORK_OS_PUBLIC_ORIGIN,
} from "./modules/work-os/marketing/site";

// Paths reachable without a session.
const PUBLIC_PREFIXES = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth",
  "/docs",
  "/api/auth",
  "/api/work-os/desktop/token",
  "/api/work-os/integrations/github/webhook",
  "/api/work-os/integrations/ghl/webhook",
  // The agent v1 namespace authenticates every route with its own bearer
  // token; the proxy cannot validate that token, and an API client must get a
  // 401 rather than a /login redirect.
  "/api/agent",
];

const WORK_OS_DESKTOP_ORIGINS = new Set([
  "https://tauri.localhost",
  "http://tauri.localhost",
  "tauri://localhost",
]);

function addDesktopCors(response: NextResponse, origin: string | null) {
  if (!origin || !WORK_OS_DESKTOP_ORIGINS.has(origin)) return response;
  response.headers.set("Access-Control-Allow-Origin", origin);
  response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  // The companion sends its own headers: the desktop control marker the
  // attendance-control route requires, and the machine cadence overrides.
  // A header missing here fails the preflight, and the webview reports the
  // blocked request as "Failed to fetch" without ever reaching a route.
  response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, X-Work-OS-Organization-Id, X-Work-OS-Desktop-Control, X-Work-OS-Cadence-Minutes, X-Work-OS-First-Follow-Up-Minutes");
  // A cross-origin caller can read the body but not custom headers unless they
  // are named here: the companion's prompter is built from these, and without
  // them the clip plays with no words on screen.
  response.headers.set("Access-Control-Expose-Headers", "X-Work-OS-Recap-Lines, X-Work-OS-Recap-Revision, X-Work-OS-Recap-Voice, X-Work-OS-Recap-Stale, X-Work-OS-Recap-Review-Key, X-Work-OS-Recap-Script-Hash, X-Work-OS-Next-Steps-Lines, X-Work-OS-Next-Steps-Voice");
  response.headers.append("Vary", "Origin");
  return response;
}

function requestHostname(request: NextRequest): string {
  const raw = request.headers.get("host") ?? request.nextUrl.host;
  const first = raw.split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("[")) return first.slice(1, first.indexOf("]") === -1 ? undefined : first.indexOf("]"));
  return first.split(":")[0] ?? first;
}

function publicSiteHosts(): Set<string> {
  const hosts = new Set<string>(WORK_OS_PUBLIC_HOSTS);
  for (const host of (process.env.WORK_OS_PUBLIC_HOSTS ?? "").split(",")) {
    const trimmed = host.trim().toLowerCase();
    if (trimmed) hosts.add(trimmed);
  }
  return hosts;
}

function isPublicSiteAsset(pathname: string): boolean {
  return pathname.startsWith("/site/work-os/")
    || pathname === "/fonts/InterVariable.woff2"
    || pathname === "/fonts/InstrumentSerif-Italic.woff2";
}

function isWorkOsDownloadEndpoint(pathname: string): boolean {
  return /^\/downloads\/work-os\/(windows|macos|linux)(\/checksums)?$/.test(pathname);
}

async function routeByHost(request: NextRequest): Promise<NextResponse | null> {
  const { pathname, search } = request.nextUrl;
  const hostname = requestHostname(request);

  if (publicSiteHosts().has(hostname)) {
    const cleanLegacy = publicSitePathForLegacyAppPath(pathname);
    if (cleanLegacy !== null) {
      return NextResponse.redirect(new URL(`${cleanLegacy}${search}`, request.url), 308);
    }
    if (isPublicSiteAsset(pathname) || isWorkOsDownloadEndpoint(pathname)) {
      return NextResponse.next();
    }
    if (pathname.length > 1 && pathname.endsWith("/") && publicSiteRewriteTarget(pathname.slice(0, -1))) {
      return NextResponse.redirect(new URL(`${pathname.slice(0, -1)}${search}`, request.url), 308);
    }
    const rewriteTarget = publicSiteRewriteTarget(pathname);
    if (rewriteTarget) {
      const url = request.nextUrl.clone();
      url.pathname = rewriteTarget;
      return NextResponse.rewrite(url);
    }
    // Workspace, auth, platform and API paths stay on the app subdomain.
    if (
      pathname === "/work-os"
      || pathname.startsWith("/work-os/")
      || pathname.startsWith("/login")
      || pathname.startsWith("/auth")
      || pathname.startsWith("/api")
      || pathname.startsWith("/docs")
      || pathname === "/privacy"
      || pathname === "/terms"
    ) {
      return NextResponse.redirect(new URL(`${pathname}${search}`, WORK_OS_APP_ORIGIN), 308);
    }
    // A person following a bad link gets the site's own not-found page. Files,
    // framework paths and other methods keep the plain answer.
    if ((request.method === "GET" || request.method === "HEAD") && !/^\/_next\//.test(pathname) && !/\.[a-z0-9]+$/i.test(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = PUBLIC_SITE_LOST;
      url.search = "";
      return NextResponse.rewrite(url, { status: 404 });
    }
    return new NextResponse("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  if ((WORK_OS_APP_HOSTS as readonly string[]).includes(hostname)) {
    const cleanLegacy = publicSitePathForLegacyAppPath(pathname);
    if (cleanLegacy !== null) {
      return NextResponse.redirect(new URL(`${cleanLegacy}${search}`, WORK_OS_PUBLIC_ORIGIN), 308);
    }
  }

  return null;
}

function isPublic(pathname: string): boolean {
  // "/" is the public landing page — page.tsx renders LandingPage for
  // anonymous visitors and Overview for signed-in users.
  if (pathname === "/") return true;
  // Public landing destinations and its explicitly published film must work
  // without a session. Keep this exact so no adjacent private route is opened.
  if (pathname === "/privacy" || pathname === "/terms") return true;
  // Public Work OS site and its published assets. The helper is exact: the
  // legacy /work-os public paths and /work-os/welcome are public, while the
  // workspace dispatcher (/work-os/workspace) and every employee route stay
  // behind the session gate. The work-os.wrazyhq.com host is routed first by
  // routeByHost(), rewriting clean public paths into this same route group.
  if (isWorkOsSitePath(pathname)) return true;
  // Public installer bytes. The route resolves the newest published release and
  // fails closed; updater grants and the release API stay private.
  if (/^\/downloads\/work-os\/(windows|macos|linux)(\/checksums)?$/.test(pathname)) return true;
  // Static public site media. Scoped to its own prefix so no employee route or
  // protected asset can inherit a prefix-wide exemption.
  if (pathname.startsWith("/site/work-os/")) return true;
  if (pathname === "/fonts/InterVariable.woff2" || pathname === "/fonts/InstrumentSerif-Italic.woff2") return true;
  if (pathname === "/landing/task-workflow.mp4" || pathname === "/landing/task-workflow.vtt") return true;
  // Dev-only fixture surface for rendered QA; NODE_ENV is inlined at build
  // time, so this branch cannot exist in a production bundle.
  if (process.env.NODE_ENV !== "production" && pathname === "/work-os-preview") return true;
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

// The Tauri updater fetches installer assets with a one-time grant instead of
// a desktop session; the download route verifies the grant itself.
function isDesktopUpdaterDownload(pathname: string): boolean {
  return /^\/api\/work-os\/desktop\/updates\/[^/]+\/download$/.test(pathname);
}

export async function proxy(request: NextRequest) {
  const hostRoute = await routeByHost(request);
  if (hostRoute) return hostRoute;

  const { pathname } = request.nextUrl;
  const origin = request.headers.get("origin");
  const desktopApiRequest = pathname.startsWith("/api/work-os/") && !!origin && WORK_OS_DESKTOP_ORIGINS.has(origin);
  if (desktopApiRequest && request.method === "OPTIONS") {
    return addDesktopCors(new NextResponse(null, { status: 204 }), origin);
  }

  // Fast local check: presence of the Better Auth session cookie. Routes must
  // still call requireUser()/getSession() for authoritative validation.
  const sessionCookie =
    request.cookies.get("better-auth.session_token")?.value ??
    request.cookies.get("__Secure-better-auth.session_token")?.value;
  const user = sessionCookie ? { id: "present" } : null;
  const response = NextResponse.next();

  const workOsBearer = pathname.startsWith("/api/work-os/") && /^Bearer\s+\S+$/i.test(request.headers.get("authorization") || "");
  // The SEO agent control route validates its own constant-time service token.
  // Let bearer requests reach that route without a browser session; no other SEO
  // route receives this exemption.
  const seoAuthorization = request.headers.get("authorization") || "";
  const seoBearer = seoAuthorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
  const seoAgentBearer =
    pathname.startsWith("/api/seo/") &&
    !!process.env.SEO_AGENT_API_TOKEN &&
    seoBearer === process.env.SEO_AGENT_API_TOKEN;
  // This one route performs its own constant-time bearer validation in the
  // Node runtime. The proxy only lets bearer-shaped requests reach it.
  const notesAgentBearer =
    pathname === "/api/agent-tools/notes" &&
    /^Bearer\s+\S+$/i.test(request.headers.get("authorization") || "");
  if (!user && !isPublic(pathname) && !workOsBearer && !seoAgentBearer && !notesAgentBearer && !isDesktopUpdaterDownload(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  // NOTE: no "/login -> /" redirect here. A session cookie can be stale
  // (revoked/expired server-side), and the proxy only checks cookie presence —
  // bouncing cookie holders away from /login would trap them in a loop where
  // they can never re-authenticate. The login page is harmless when signed in.

  return desktopApiRequest ? addDesktopCors(response, origin) : response;
}

export const config = {
  // Run on everything except Next internals and static assets. API routes ARE
  // matched on purpose — they must be authenticated too.
  // EXCEPTION: /api/downloads is excluded so Next doesn't buffer+truncate large
  // uploads at proxyClientMaxBodySize (10MB). That route does its own fast
  // getSession() auth check instead. (Add other large-upload routes here too.)
  // /api/mcp and the admin MCP route are excluded for the same body limit: both
  // validate their own bearer token and may carry an 8 MB base64
  // completion-evidence payload.
  matcher: [
    "/((?!_next/static|_next/image|api/downloads|api/files/[^/]+/upload|api/mcp|api/agent/admin/mcp|favicon.ico|icon.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|lottie|wasm)$).*)",
  ],
};
