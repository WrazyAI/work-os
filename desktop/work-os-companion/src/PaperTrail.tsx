import { memo } from "react";
import "./entries/paperTrail.css";

/** Paint order: the last card lies on top, in the middle of the fan. */
const decks = {
  launch: ["Schedule", "Focus", "Tasks"],
  admin: ["Payroll", "Insights", "People"],
} as const;
const titles = { launch: "Wrazy HQ", admin: "Administration" } as const;

export type TrailDeck = keyof typeof decks;

function PaperCards({ deck }: { deck: TrailDeck }) {
  return (
    <div className="trail-deck" aria-hidden="true">
      {decks[deck].map((name, index) => (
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
              {name === "People" && (
                <>
                  <circle cy="-31" r="21" />
                  {[58, 46, 34, 22, 10].map((r) => (
                    <path
                      key={r}
                      d={`M${-r} 56A${r} ${r} 0 0 1 ${r} 56`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="6"
                    />
                  ))}
                </>
              )}
              {name === "Payroll" &&
                Array.from({ length: 7 }, (_, i) => (
                  <ellipse
                    key={i}
                    cy={42 - i * 14}
                    rx="50"
                    ry="17"
                    fill={i === 6 ? "currentColor" : "var(--stock)"}
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                ))}
              {name === "Insights" &&
                Array.from({ length: 12 }, (_, i) => {
                  const height = [20, 34, 28, 46, 40, 60, 52, 74, 66, 88, 82, 108][i]!;
                  return (
                    <rect key={i} x={-65 + i * 11} y={56 - height} width="7" height={height} />
                  );
                })}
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

export const TrailCards = memo(PaperCards);

export function PaperTrail({
  stage,
  deck = "launch",
  ready = false,
  exiting = ready,
  onFinish,
}: {
  stage: string;
  /** `admin` opens under the title bar while administration's code arrives. */
  deck?: TrailDeck;
  /** The content is mounted underneath: step aside for input and readers. */
  ready?: boolean;
  exiting?: boolean;
  onFinish?: () => void;
}) {
  return (
    <div
      className={deck === "admin" ? "trail-screen trail-admin" : "boot-overlay trail-screen"}
      data-phase={exiting ? "exit" : ready ? "ready" : "loading"}
      aria-hidden={ready || undefined}
      onAnimationEnd={(event) => {
        if (exiting && event.target === event.currentTarget) onFinish?.();
      }}
    >
      <div className="trail-stack">
        <TrailCards deck={deck} />
      </div>
      <div className="trail-signature">
        <h1>{titles[deck]}</h1>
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
