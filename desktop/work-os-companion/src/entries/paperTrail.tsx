// Standalone preview only. No vault, attendance or session requests.
import "./appEntry";
import { memo, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { workOsQueryClient } from "../queryClient";
import { NotificationProvider } from "../NotificationFlyouts";
import { applyBootTheme, watchSystemTheme } from "../appearance";
import { BOOT_STAGE_COPY } from "../BootHandoff";
import TodayPreview from "../TodayPreview";
import "./paperTrail.css";

const cards = ["Schedule", "Focus", "Tasks"] as const;

function PaperCards() {
  return (
    <div className="trail-deck" aria-hidden="true">
      {cards.map((name, index) => (
        <div key={name} className="trail-sheet">
          <svg viewBox="0 0 182 244" fill="currentColor">
            <text
              x="91"
              y="36"
              textAnchor="middle"
              fontSize="20"
              fontWeight="650"
              letterSpacing="-1"
            >
              {name}
            </text>
            <path d="M16 50H166M16 205H166" stroke="currentColor" />
            <g transform="translate(91 122)">
              {name === "Schedule" && (
                <>
                  <circle r="10" />
                  {Array.from({ length: 36 }, (_, i) => (
                    <rect
                      key={i}
                      x="-2"
                      y="18"
                      width="4"
                      height={i % 3 ? 34 : 48}
                      transform={`rotate(${i * 10})`}
                    />
                  ))}
                </>
              )}
              {name === "Focus" &&
                Array.from({ length: 22 }, (_, i) => (
                  <ellipse
                    key={i}
                    rx="66"
                    ry="21"
                    fill="none"
                    stroke="currentColor"
                    transform={`rotate(${(i * 180) / 22})`}
                  />
                ))}
              {name === "Tasks" && (
                <path
                  d="M-54 1L-13 42L55 -39"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="18"
                />
              )}
            </g>
            {Array.from({ length: 28 }, (_, i) => (
              <rect
                key={i}
                x={17 + i * 3}
                y="217"
                width={1 + ((i * i) % 5) * 0.35}
                height="12"
              />
            ))}
            <text
              x="162"
              y="230"
              textAnchor="end"
              fontSize="17"
              fontWeight="550"
            >
              0{index + 1}
            </text>
          </svg>
        </div>
      ))}
    </div>
  );
}

const Dashboard = memo(TodayPreview);
const Deck = memo(PaperCards);

function Preview() {
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    // Keep the stack still through the first layout and paint of My Day.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setPainted(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const [phase, setPhase] = useState<
    keyof typeof BOOT_STAGE_COPY | "exit" | "done"
  >("vault_loading");
  useEffect(() => {
    if (!painted) return;
    // Simulate the two startup events only in this demo. My Day is already mounted.
    const read = window.setTimeout(() => setPhase("data_loading"), 1250);
    const ready = window.setTimeout(() => setPhase("exit"), 2850);
    const stop = watchSystemTheme(() => {
      if (document.documentElement.dataset.themePreference === "system")
        applyBootTheme();
    });
    return () => {
      clearTimeout(read);
      clearTimeout(ready);
      stop();
    };
  }, [painted]);
  useEffect(() => {
    if (phase !== "exit") return;
    const fallback = window.setTimeout(() => setPhase("done"), 900);
    return () => clearTimeout(fallback);
  }, [phase]);

  return (
    <>
      <div className="trail-day" inert={phase !== "done"} data-phase={phase}>
        <Dashboard />
      </div>
      {phase !== "done" && (
        <div
          className="trail-screen"
          data-painted={painted}
          data-phase={phase}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && phase === "exit")
              setPhase("done");
          }}
        >
          <div className="trail-stack">
            <Deck />
          </div>
          <div className="trail-signature">
            <h1>WrazyOS</h1>
            <div className="trail-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <div role="status">
              {BOOT_STAGE_COPY[phase === "exit" ? "data_loading" : phase]}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={workOsQueryClient}>
    <NotificationProvider>
      <Preview />
    </NotificationProvider>
  </QueryClientProvider>,
);
