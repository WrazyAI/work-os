"use client";

import { useRef, type KeyboardEvent } from "react";
import type { AgentApiRole } from "../agent-api-docs";
import styles from "./ManualDocs.module.css";

const OPTIONS: Array<{ id: AgentApiRole; label: string }> = [
  { id: "employee", label: "Employee" },
  { id: "admin", label: "Administrator" },
];

export default function RoleSwitch({
  role,
  onChange,
}: {
  role: AgentApiRole;
  onChange: (role: AgentApiRole) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function focusAndChoose(index: number) {
    const normalized = (index + OPTIONS.length) % OPTIONS.length;
    onChange(OPTIONS[normalized].id);
    refs.current[normalized]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      focusAndChoose(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      focusAndChoose(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusAndChoose(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusAndChoose(OPTIONS.length - 1);
    }
  }

  return (
    <div className={styles.roleSwitch} role="radiogroup" aria-label="Choose the API role">
      {OPTIONS.map((option, index) => {
        const checked = option.id === role;
        return (
          <button
            key={option.id}
            ref={(node) => { refs.current[index] = node; }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            className={styles.roleOption}
            onClick={() => { if (!checked) onChange(option.id); }}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
