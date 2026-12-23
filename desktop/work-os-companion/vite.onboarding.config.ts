import { defineConfig, mergeConfig } from "vite";
import { resolve } from "node:path";
import base from "./vite.config";
import { roleSuggestions } from "./onboarding-studio/suggest.server";

/**
 * Preview server for the Paper Trail onboarding studies (onboarding-studio/).
 *
 * Its own port and dependency cache keep it clear of the other worktrees, which
 * link the same node_modules and would otherwise share one Vite cache. Nothing
 * in src-tauri, the app build or the release workflow references this file, and
 * onboarding-studio/ is not an input of the production build.
 */
export default mergeConfig(
  base,
  defineConfig({
    plugins: [roleSuggestions(resolve(__dirname, "../.."))],
    cacheDir: "dist/.vite-onboarding",
    server: {
      port: 5316,
      strictPort: true,
      host: "127.0.0.1",
      // The brand face lives in the repository's public/fonts, outside this package.
      fs: { allow: [resolve(__dirname, "../..")] },
    },
  }),
);
