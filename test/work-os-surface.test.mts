// work-os surface guard.
//
// The work-os repo intentionally ships a thin, standalone layout (no shared
// Shell/sidebar/providers) and its own minimal next.config.mjs. The 2026-09-11
// convergence canary showed that bulk syncing between work-os and agent-os
// clobbers whichever side is treated as the source of truth. This test fails
// fast if work-os's standalone surface is replaced by agent-os variants.
//
// This file is work-os-only. agent-os has its own guard:
// test/agent-os-surface.test.mts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const REQUIRED_PATHS = [
  "src/app/layout.tsx",
  "src/app/globals.css",
  "src/app/work-os/(site)/layout.tsx",
  "src/app/work-os/(site)/page.tsx",
  "src/app/work-os/workspace/page.tsx",
  "src/app/login/page.tsx",
  "src/app/forgot-password/page.tsx",
  "src/app/reset-password/page.tsx",
  "src/lib/passwordResetEmail.ts",
  "src/lib/work-os-proposals.ts",
  "src/lib/work-os-employee-tasks.ts",
  "src/proxy.ts",
  "next.config.mjs",
  "design.md",
  "desktop/work-os-companion/package.json",
];

test("work-os surface files exist", () => {
  const missing = REQUIRED_PATHS.filter((relativePath) => !existsSync(path.join(root, relativePath)));
  assert.deepEqual(missing, [], `missing work-os surface files: ${missing.join(", ")}`);
});

test("work-os layout stays standalone (no agent-os shell imports)", () => {
  const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
  assert.doesNotMatch(layout, /@\/components\//, "work-os layout must not import agent-os components");
  assert.doesNotMatch(layout, /Wrazy HQ/, "work-os layout keeps its own Work OS metadata");
  assert.equal(
    existsSync(path.join(root, "src/components")),
    false,
    "src/components is an agent-os surface and must not appear in work-os",
  );
});

test("work-os keeps its own next config", () => {
  assert.ok(existsSync(path.join(root, "next.config.mjs")), "next.config.mjs must exist in work-os");
});

test("password reset is public and wired for every role", () => {
  const login = readFileSync(path.join(root, "src/app/login/page.tsx"), "utf8");
  const loginStyles = readFileSync(path.join(root, "src/app/login/login.module.css"), "utf8");
  const forgot = readFileSync(path.join(root, "src/app/forgot-password/page.tsx"), "utf8");
  const reset = readFileSync(path.join(root, "src/app/reset-password/page.tsx"), "utf8");
  const auth = readFileSync(path.join(root, "src/lib/auth.ts"), "utf8");
  const proxy = readFileSync(path.join(root, "src/proxy.ts"), "utf8");

  assert.match(login, /aria-label="Sign in to Wrazy HQ"/, "the auth form must identify Wrazy HQ");
  assert.match(login, /<h1 id="login-title">Welcome back\.<\/h1>/, "the auth screen must retain its semantic sign-in heading");
  assert.doesNotMatch(login, />Work OS<\/h1>/, "the old Work OS title must be gone");
  assert.match(login, /import styles from "\.\/login\.module\.css"/, "the auth screen must own its scoped visual treatment");
  assert.match(loginStyles, /\.formContent h1\s*\{[^}]*color:\s*var\(--login-ink\)/, "the title must own its readable color rather than inherit a global heading token");
  assert.match(login, /\/forgot-password/, "the auth screen must offer the reset flow");
  assert.match(forgot, /\/api\/auth\/request-password-reset/, "the forgot page requests the reset email");
  assert.match(reset, /\/api\/auth\/reset-password/, "the reset page submits the new password");
  assert.match(reset, /searchParams\.get\("token"\)/, "the reset page reads the email token");
  assert.match(auth, /sendResetPassword/, "Better Auth must send reset emails");
  assert.match(auth, /baseURL:\s*\n?\s*process\.env\.BETTER_AUTH_URL\?\.trim\(\)/, "the auth base URL must be pinned: cloudflared forwards to localhost, so request-derived reset links pointed at https://localhost:3000");
  assert.match(proxy, /"\/forgot-password"/, "the reset request page must be public");
  assert.match(proxy, /"\/reset-password"/, "the reset page must be public");
});
