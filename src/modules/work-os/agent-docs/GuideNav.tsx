"use client";

import { useRef } from "react";
import type { AgentApiGuideSection } from "../agent-api-docs";
import { useActiveGuideSection } from "./useActiveGuideSection";
import styles from "./ManualDocs.module.css";

function groupsOf(sections: readonly AgentApiGuideSection[]) {
  const groups: Array<{ name: string; sections: AgentApiGuideSection[] }> = [];
  for (const section of sections) {
    const last = groups[groups.length - 1];
    if (!last || last.name !== section.group) groups.push({ name: section.group, sections: [section] });
    else last.sections.push(section);
  }
  return groups;
}

function NavList({
  sections,
  active,
  onNavigate,
}: {
  sections: readonly AgentApiGuideSection[];
  active: string;
  onNavigate?: () => void;
}) {
  return (
    <>
      {groupsOf(sections).map((group) => (
        <div key={group.name} className={styles.navGroup}>
          <p className={styles.navGroupLabel}>{group.name}</p>
          <ul className={styles.navList}>
            {group.sections.map((section) => {
              const current = active === section.id;
              return (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className={`${styles.navLink} ${current ? styles.navLinkActive : ""}`}
                    aria-current={current ? "location" : undefined}
                    onClick={onNavigate}
                  >
                    <span className={styles.navDot} aria-hidden="true" />
                    {section.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}

export default function GuideNav({ sections }: { sections: readonly AgentApiGuideSection[] }) {
  const active = useActiveGuideSection(sections);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const activeLabel = sections.find((section) => section.id === active)?.label ?? sections[0]?.label ?? "Contents";

  function closeMobile() {
    if (detailsRef.current) detailsRef.current.open = false;
  }

  return (
    <>
      <details ref={detailsRef} className={styles.mobileContents}>
        <summary>
          <span className={styles.mobileContentsLabel}>Contents</span>
          <strong>{activeLabel}</strong>
          <span className={styles.mobileChevron} aria-hidden="true">⌄</span>
        </summary>
        <nav aria-label="Guide contents" className={styles.mobileNav}>
          <NavList sections={sections} active={active} onNavigate={closeMobile} />
        </nav>
      </details>
      <aside className={styles.guideRail} aria-label="Guide contents">
        <p className={styles.railLabel}>On this page</p>
        <nav>
          <NavList sections={sections} active={active} />
        </nav>
      </aside>
    </>
  );
}
