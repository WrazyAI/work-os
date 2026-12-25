import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/** Session-aware header state for the public docs. The guide stays readable if
 * session resolution is unavailable. */
export const getDocsSignedIn = cache(async (): Promise<boolean> => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    return Boolean(session?.user);
  } catch {
    return false;
  }
});
