"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import WebPortraits, { type WebPortraitScope } from "@/modules/work-os/WebPortraits";

export default function WorkOsProviders({ portraits = null, children }: { portraits?: WebPortraitScope | null; children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><WebPortraits scope={portraits}>{children}</WebPortraits></QueryClientProvider>;
}
