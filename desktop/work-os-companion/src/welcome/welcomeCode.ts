import { lazy } from "react";

type WelcomeModule = typeof import("./RedesignWelcome");

/** The welcome is its own chunk, loaded ahead by useWelcome for the one launch
 * that needs it. */
let loaded: WelcomeModule | null = null;
export const loadWelcome = () => import("./RedesignWelcome").then((module) => (loaded = module));

/** Code that is already here is drawn in the same render. Otherwise React keeps
 * an empty fallback up for about 300ms, and the new page shows through it. */
export const RedesignWelcome = lazy(() => {
  const here = loaded;
  return here ? { then: (resolve: (module: WelcomeModule) => void) => resolve(here) } as unknown as Promise<WelcomeModule> : loadWelcome();
});
