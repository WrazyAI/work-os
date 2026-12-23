import Link from "next/link";
import type { AgentApiRole } from "../agent-api-docs";
import { getAgentApiRoleModel } from "../agent-api-roles";
import styles from "./ManualDocs.module.css";

export type DocsHeaderLink = {
  label: string;
  href: string;
  external?: boolean;
};

export function BrandMark() {
  return (
    <svg className={styles.brandMark} width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7.5" fill="#1b1d19" />
      <path
        d="M7.5 11 11.25 21.5 16 14.5 20.75 21.5 24.5 11"
        fill="none"
        stroke="#d2fc64"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function DocsHeader({
  role,
  signedIn,
  links,
}: {
  role: AgentApiRole;
  signedIn: boolean;
  links?: DocsHeaderLink[];
}) {
  const model = getAgentApiRoleModel(role);
  const navLinks: DocsHeaderLink[] = links ?? [
    { label: "Quickstart", href: "#quickstart" },
    { label: "Endpoints", href: "#endpoints" },
    { label: "OpenAPI", href: model.openapiUrl, external: true },
  ];

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" prefetch={false} className={styles.brand} aria-label="Wrazy HQ home">
          <BrandMark />
          <span>
            Wrazy HQ<span className={styles.brandDot}>.</span>
          </span>
        </Link>
        <span className={styles.headerDivider} aria-hidden="true">/</span>
        <span className={styles.headerLabel}>Developer docs</span>
        <nav className={styles.headerNav} aria-label="Developer documentation">
          {navLinks.map((link) => (
            link.external ? (
              <a key={link.label} href={link.href} target="_blank" rel="noreferrer">
                {link.label} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <a key={link.label} href={link.href}>{link.label}</a>
            )
          ))}
        </nav>
        <Link href={signedIn ? "/work-os/workspace" : "/login"} prefetch={false} className={styles.authLink}>
          {signedIn ? "Dashboard" : "Sign in"} <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </header>
  );
}
