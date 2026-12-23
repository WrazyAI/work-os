import type { Metadata } from "next";
import LostPage from "@/modules/work-os/marketing/LostPage";

export const metadata: Metadata = {
  title: "Page not found — Work OS",
  robots: { index: false, follow: false },
};

export default function SiteNotFound() {
  return <LostPage />;
}
