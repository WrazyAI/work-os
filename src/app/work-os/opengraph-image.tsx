import { ImageResponse } from "next/og";

export const alt = "Work OS by Wrazy — A day with Otto";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** A self-contained Daylight card: no external image/font requests for crawlers. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "54px 64px 46px",
          color: "#191b16",
          background: "#f3f1e9",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 46,
                height: 46,
                borderRadius: 11,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#191b16",
                color: "#fffdf6",
                fontSize: 27,
                fontWeight: 800,
              }}
            >
              W
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: 28, fontWeight: 760, letterSpacing: -1.6 }}>Work OS</span>
              <span style={{ fontSize: 17, color: "#62645c" }}>by Wrazy</span>
            </div>
          </div>
          <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: 2.4, color: "#ff643a" }}>DESKTOP COMPANION</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 690 }}>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 138, lineHeight: 0.88, fontWeight: 800, letterSpacing: -10 }}>
              <span>A day</span>
              <span>
                with <span style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontWeight: 400, color: "#344fe4", letterSpacing: -6 }}>Otto.</span>
              </span>
            </div>
            <div style={{ marginTop: 26, fontSize: 23, lineHeight: 1.45, color: "#34362f", maxWidth: 560 }}>
              Plan your work, check in along the way and finish with a report you’ve reviewed.
            </div>
          </div>

          <div
            style={{
              position: "relative",
              width: 338,
              height: 338,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              padding: 22,
              borderRadius: 18,
              overflow: "hidden",
              background: "#ffe6b0",
              border: "1px solid rgba(25,27,22,.18)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, letterSpacing: 1.2, color: "#191b16" }}>
              <span>FIG. 01 / MY DAY</span>
              <span>09:00</span>
            </div>
            <div
              style={{
                position: "absolute",
                top: 62,
                right: 58,
                width: 146,
                height: 146,
                borderRadius: 999,
                background: "#ff6337",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ width: 114, height: 114, borderRadius: 999, border: "2px dashed rgba(255,253,246,.55)" }} />
            </div>
            <div
              style={{
                position: "absolute",
                left: -30,
                right: -30,
                bottom: 92,
                height: 112,
                borderRadius: "50% 50% 0 0",
                background: "#24231d",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: -40,
                right: -40,
                bottom: -54,
                height: 145,
                borderRadius: "50% 50% 0 0",
                background: "#171710",
              }}
            />
            <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", marginTop: "auto", color: "#fffdf2" }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.6, color: "#d2fc64" }}>MORNING · SET THE TONE</span>
              <span style={{ marginTop: 5, fontSize: 33, fontWeight: 750, letterSpacing: -1.6 }}>Pick your first task.</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 17 }}>
          <div style={{ display: "flex", gap: 10 }}>
            <span style={{ padding: "7px 14px", borderRadius: 999, background: "#d2fc64", color: "#171914", fontWeight: 700 }}>Plan</span>
            <span style={{ padding: "7px 14px", borderRadius: 999, background: "#344fe4", color: "#fffdf6", fontWeight: 700 }}>Check in</span>
            <span style={{ padding: "7px 14px", borderRadius: 999, background: "#ff643a", color: "#191b16", fontWeight: 700 }}>Report</span>
          </div>
          <span style={{ color: "#62645c" }}>app.wrazyhq.com/work-os</span>
        </div>
      </div>
    ),
    size,
  );
}
