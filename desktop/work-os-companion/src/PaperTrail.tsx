import { memo } from "react";
import "./entries/paperTrail.css";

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

const Deck = memo(PaperCards);

export function PaperTrail({
  stage,
  ready = false,
  exiting = ready,
  onFinish,
}: {
  stage: string;
  /** The content is mounted underneath: step aside for input and readers. */
  ready?: boolean;
  exiting?: boolean;
  onFinish?: () => void;
}) {
  return (
    <div
      className="boot-overlay trail-screen"
      data-phase={exiting ? "exit" : ready ? "ready" : "loading"}
      aria-hidden={ready || undefined}
      onAnimationEnd={(event) => {
        if (exiting && event.target === event.currentTarget) onFinish?.();
      }}
    >
      <div className="trail-stack">
        <Deck />
      </div>
      <div className="trail-signature">
        <h1>Wrazy HQ</h1>
        <div className="trail-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div role="status">{stage}</div>
      </div>
    </div>
  );
}
