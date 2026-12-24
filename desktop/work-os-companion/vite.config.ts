/// <reference types="vitest/config" />
import { defineConfig, normalizePath } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { textScalePlugin } from "./src/textScale";
import type { GetModuleInfo } from "rollup";

// Module ids use forward slashes on every platform, Windows included.
const COMPANION_ENTRY = normalizePath(resolve(__dirname, "src/entries/avatarEntry.tsx"));

/** Every stylesheet the floating companion's components import (statically)
 * goes into one `companion-styles` chunk, loaded before each window's own
 * stylesheet. Without it Rollup scatters those sheets across several shared
 * chunks and the main window's cascade order shifts. The companion's global
 * sheets arrive through `entries/avatar-entry.css`, whose inlined @imports are
 * not graph edges and therefore stay out of this rule. */
function createManualChunks() {
  const reachable = new Map<string, boolean>();
  const reachesCompanion = (id: string, getModuleInfo: GetModuleInfo, trail = new Set<string>()): boolean => {
    const known = reachable.get(id);
    if (known !== undefined) return known;
    if (id === COMPANION_ENTRY) return true;
    if (trail.has(id)) return false;
    trail.add(id);
    const info = getModuleInfo(id);
    const importers = info?.importers ?? [];
    const result = importers.some((importer) => reachesCompanion(importer, getModuleInfo, trail));
    trail.delete(id);
    if (trail.size === 0) reachable.set(id, result);
    return result;
  };
  return (id: string, { getModuleInfo }: { getModuleInfo: GetModuleInfo }) => {
    if (/\.css($|\?)/.test(id) && !id.includes("/src/entries/") && reachesCompanion(id, getModuleInfo)) return "companion-styles";
    if (id.includes("/node_modules/lucide-react/")) return "icons";
    if (/\/node_modules\/(react|react-dom|scheduler|@tanstack)\//.test(id)) return "vendor-react";
    if (id.includes("/node_modules/@tauri-apps/")) return "vendor-tauri";
    return undefined;
  };
}
const workOsManualChunks = createManualChunks();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ["react", "react-dom"],
    // Shared modules under packages/work-os-shared resolve their React imports
    // from this package. The companion CI installs only its own dependencies,
    // so map @wrazy/work-os-shared/* directly and point every React entry at
    // the companion copy instead of walking up to a root node_modules that is
    // not installed there.
    alias: [
      { find: /^@wrazy\/work-os-shared\/(.*)$/, replacement: resolve(__dirname, "../../packages/work-os-shared/src/$1") },
      { find: /^react$/, replacement: resolve(__dirname, "node_modules/react/index.js") },
      { find: /^react\/jsx-runtime$/, replacement: resolve(__dirname, "node_modules/react/jsx-runtime.js") },
      { find: /^react-dom$/, replacement: resolve(__dirname, "node_modules/react-dom/index.js") },
      { find: /^react-dom\/client$/, replacement: resolve(__dirname, "node_modules/react-dom/client.js") },
    ],
  },
  // The monorepo root has its own postcss.config.mjs (for the web app). This
  // inline config stops Vite/Vitest from searching upward and trying to load
  // plugins that the companion package does not install. Tailwind here comes
  // from @tailwindcss/vite, not PostCSS. The text-scale seam rides this inline
  // config so every px text size follows `--text-scale` (appearance.ts).
  css: { postcss: { plugins: [textScalePlugin()] } },
  clearScreen: false,
  server: {
    // Paper Trail's TrailInter face lives in the repo-level public/fonts folder.
    // Dev serves that exact file; production bundles the same asset URL.
    fs: { allow: [__dirname, resolve(__dirname, "../../public/fonts/InterVariable.woff2")] },
    port: 1420,
    strictPort: true,
    // Dev-fixture only (mirrors the ?preview-* bootstrap): when the browser
    // build runs against the deployed Work OS API through ?token=, the API
    // base is this dev server itself, and /api is proxied so browser E2E
    // suites stay same-origin (the API sends no CORS headers by design).
    proxy: process.env.VITE_WORK_OS_API_PROXY
      ? { "/api": { target: process.env.VITE_WORK_OS_API_PROXY, changeOrigin: true, secure: true } }
      : undefined,
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "chrome105",
    minify: "esbuild",
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        debug: resolve(__dirname, "debug.html"),
      },
      // The main window and the floating companion load separate entries.
      // Shared vendor code lands in a few stable chunks instead of many small
      // shared fragments (a fragmented startup was the reason an earlier
      // lazy-App attempt was reverted; docs/performance-implementation.md §G).
      output: { manualChunks: workOsManualChunks },
    },
  },
  // GitHub's Mac runners can take twice as long as usual, and the default five
  // seconds has failed a release build over a test that passes everywhere else.
  test: { environment: "node", include: ["src/**/*.test.{ts,tsx}"], testTimeout: 20_000 },
});
