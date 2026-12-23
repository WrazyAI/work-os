"use client";

import { useEffect, type AnchorHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from "react";
import { useRouter } from "next/navigation";
import {
  downloadGuidePath,
  downloadHref,
  type DownloadChannel,
  type DownloadGuidePlatform,
} from "./download-guides";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "download"> & {
  ref?: Ref<HTMLAnchorElement>;
  platform: DownloadGuidePlatform;
  channel?: DownloadChannel;
  children: ReactNode;
  /** Called once the installer request has been made. Return the milliseconds
   * the page needs before its guide opens; nothing waits on the download. */
  onStarted?: () => number;
};

/** The one guide waiting to open, shared so that a click on any download link
 * replaces whatever an earlier one had planned. */
let departure: number | null = null;
/** A guide is already opening, so this page can go away at any moment. */
let leaving = false;
function cancelDeparture() {
  if (departure !== null) window.clearTimeout(departure);
  departure = null;
}

/** Starts the real installer download, then immediately opens its install
 * guide. A modified click keeps the browser's own behaviour so a visitor can
 * still open the file in a new tab. */
export default function DownloadLink({ platform, channel = "stable", children, onClick, onStarted, ...rest }: Props) {
  const router = useRouter();
  useEffect(() => () => {
    cancelDeparture();
    leaving = false;
  }, []);

  function startGuidedDownload(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) return;

    event.preventDefault();
    // Keep the download independent of the route change: the temporary anchor
    // is a real user-gesture download, and removing it does not cancel it.
    const link = document.createElement("a");
    link.href = downloadHref(platform, channel);
    link.download = "";
    link.style.display = "none";
    document.body.append(link);
    link.click();
    link.remove();

    const openGuide = () => {
      leaving = true;
      router.push(downloadGuidePath(platform, channel));
    };
    const wait = onStarted?.() ?? 0;
    // The latest click decides which guide opens. Once an earlier click has
    // started one, waiting would let that page arrive first and win.
    cancelDeparture();
    if (wait <= 0 || leaving) {
      openGuide();
      return;
    }
    departure = window.setTimeout(openGuide, wait);
  }

  return (
    <a
      {...rest}
      href={downloadHref(platform, channel)}
      download
      onClick={startGuidedDownload}
    >
      {children}
    </a>
  );
}
