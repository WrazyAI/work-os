import { lazy, useEffect, useState } from "react";

type AdminModule = typeof import("./admin/AdminWorkspace");

/** Administration ships as its own chunk. This module is the one place that
 * asks for it, so a switch can hold the Paper Trail screen until the code is
 * here. A Suspense fallback cannot do that job: React keeps one on screen for
 * about 300ms after the code has arrived. */
let request: Promise<AdminModule> | null = null;
let loaded: AdminModule | null = null;

export function loadAdminWorkspace(): Promise<AdminModule> {
  if (!request) {
    request = import("./admin/AdminWorkspace");
    request.then(
      (module) => { loaded = module; },
      // Forget a failed read, so the next request asks again.
      () => { request = null; },
    );
  }
  return request;
}

/** Code that is already here resolves in the same render, so a warm switch goes
 * straight from one workspace to the other without an empty frame between. */
export const AdminWorkspace = lazy(() => {
  const here = loaded;
  return here
    ? { then: (resolve: (module: AdminModule) => void) => resolve(here) } as unknown as Promise<AdminModule>
    : loadAdminWorkspace();
});

/** True once administration can render. A failed load also counts: rendering
 * then raises the real error to the window's error boundary, where waiting
 * would never end. */
export function useAdminWorkspaceReady(needed: boolean): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    // `loaded` is not a reason to skip: the code can land between the render
    // that said "not yet" and this effect, and only a state change ends that wait.
    if (!needed || settled) return;
    let current = true;
    const done = () => { if (current) setSettled(true); };
    loadAdminWorkspace().then(done, done);
    return () => { current = false; };
  }, [needed, settled]);
  return settled || loaded !== null;
}
