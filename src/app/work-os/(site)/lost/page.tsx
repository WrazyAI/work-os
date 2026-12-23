import { notFound } from "next/navigation";

/** The proxy sends unknown public-site addresses here so they get the site's
 * own not-found page, with a real 404 status. */
export default function LostAddress() {
  notFound();
}
