import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { absolute: "Sign in to Wrazy HQ" },
  description: "Sign in to your Wrazy HQ workspace. Accounts are invitation only.",
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
