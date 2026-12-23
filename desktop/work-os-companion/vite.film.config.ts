/// <reference types="vitest/config" />
import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";

/**
 * The filming build.
 *
 * `scripts/shoot-guide-films.mjs` photographs the real companion, which means it
 * needs the development-only scaffolding: the `?offline` fixture boot and the
 * `?preview-*` routes. It also needs the app to behave like the app — under the
 * dev server a single click re-renders this very large component tree slowly
 * enough to stall the capture for about a second, which would put a visible
 * freeze in the middle of every film, and would be a lie about how the product
 * actually performs.
 *
 * So this build keeps Vite's production pipeline (React in production mode,
 * esbuild minification) and only forces the development flags to stay true, so
 * the fixture entry points survive. It is a capture rig, never a shipped
 * artifact: nothing in `src-tauri` or the release workflow references it.
 */
const FILM_TASKS = ["Review desktop recovery states", "Publish the employee checklist", "Check the installer links", "Reply to the design review", "Update the connect-screen notes", "Test the retry button", "Tidy the release checklist", "Share the handoff summary"];

export default mergeConfig(
  base,
  defineConfig({
    define: {
      "import.meta.env.DEV": "true",
      "import.meta.env.PROD": "false",
    },
    build: { outDir: "dist-film", sourcemap: false },
    plugins: [{
      // Every film follows the same made-up employee through one day.
      name: "film-demo-person",
      enforce: "pre",
      transform(code, id) {
        if (!/\/src\/.*\.tsx?$/.test(id)) return;
        if (id.endsWith("/src/OnboardingPreview.tsx")) code = code.replaceAll("Alex Morgan", "Sam Rivera").replaceAll("Jamie Mensah", "Alex Morgan").replaceAll("jamie@wrazy.com", "alex@example.com");
        return code
          .replaceAll("David Z", "Alex Morgan")
          .replaceAll("david@example.", "alex@example.")
          .replaceAll("david-debug", "alex-demo")
          .replaceAll("WrazyAI/work-os", "northwind/desktop-app")
          .replaceAll("Fixture note ${index + 1}: continued", "Update ${index + 1}: continued")
          .replaceAll('`Review task ${String(index + 1).padStart(2, "0")} before the next handoff`', JSON.stringify(FILM_TASKS) + "[index % 8] + (index > 7 ? ` (part ${Math.floor(index / 8) + 1})` : '')")
          .replaceAll("2026-09-18T20:00", "2026-11-04T16:41")
          .replace("return { ...avatarFixtureFacts(), openTasks: taskOptions.length", "return { ...avatarShiftProgressFixtureFacts(), openTasks: taskOptions.length")
          // The setup preview has no attendance answer. A new employee who has
          // not started work gets this one.
          .replace("simulated={simulated} busy={false} onSubmit={async () => undefined}", 'simulated={simulated} busy={false} onSubmit={async () => ({ source: "worktivity", state: "off_shift", message: "Start working when you’re ready. Your status appears here on its own." }) as never}');
      },
    }],
  }),
);
