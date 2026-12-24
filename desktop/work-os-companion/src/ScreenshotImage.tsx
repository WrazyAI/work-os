import { useEffect, useState } from "react";
import { apiRequestBlob } from "./api";

const blobUrls = new Map<string, Promise<string>>();
function screenshotUrl(summaryId: string, size: "thumb" | "preview" | "full") {
  const path = `/api/work-os/evidence/screenshots/${encodeURIComponent(summaryId)}/preview?size=${size}`;
  let pending = blobUrls.get(path);
  if (!pending) {
    pending = apiRequestBlob(path).then((blob) => URL.createObjectURL(blob)).catch((error) => {
      blobUrls.delete(path);
      throw error;
    });
    blobUrls.set(path, pending);
  }
  return pending;
}

export function ScreenshotImage({ summaryId, size, alt, className, srcOverride, unavailableLabel = "Unavailable", onMeasure }: { summaryId: string; size: "thumb" | "preview" | "full"; alt: string; className?: string; srcOverride?: string | null; unavailableLabel?: string; onMeasure?: (width: number, height: number) => void }) {
  const [url, setUrl] = useState<string | null>(srcOverride ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    if (srcOverride) {
      setUrl(srcOverride);
      setFailed(false);
      return;
    }
    setUrl(null);
    setFailed(false);
    screenshotUrl(summaryId, size).then((value) => { if (active) setUrl(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [size, srcOverride, summaryId]);
  if (failed) return <span className={`eod-shot-unavailable ${className ?? ""}`}>{unavailableLabel}</span>;
  if (!url) return <span className={`eod-shot-skeleton ${className ?? ""}`} aria-hidden="true" />;
  return <img className={className} src={url} alt={alt} loading="lazy" onLoad={(event) => onMeasure?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} onError={() => { setFailed(true); setUrl(null); }} />;
}

export type PreviewResolver = (summaryId: string, size: "thumb" | "preview" | "full") => string | null;
