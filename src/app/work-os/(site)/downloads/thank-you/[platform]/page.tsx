import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DOWNLOAD_GUIDES, downloadGuide, downloadHref } from "@/modules/work-os/marketing/download-guides";
import FileCheck, { ChannelChecksumsLink, ChannelFileVerification } from "@/modules/work-os/marketing/FileCheck";
import { GuideChannelSync } from "@/modules/work-os/marketing/guide-channel";
import InstallSteps from "@/modules/work-os/marketing/InstallSteps";
import NightlyGuideNotice, { ChannelDownloadAgainLink, GuidePlatformSwitch } from "@/modules/work-os/marketing/NightlyGuideNotice";
import PlatformMark from "@/modules/work-os/marketing/PlatformMark";
import SitePage from "@/modules/work-os/marketing/SitePage";
import WarningMark from "@/modules/work-os/marketing/WarningMark";
import page from "@/modules/work-os/marketing/site-page.module.css";
import styles from "@/modules/work-os/marketing/download-guide.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return DOWNLOAD_GUIDES.map((guide) => ({ platform: guide.platform }));
}

export async function generateMetadata({ params }: { params: Promise<{ platform: string }> }): Promise<Metadata> {
  const platform = (await params).platform;
  const guide = downloadGuide(platform);
  if (!guide) return { title: "Install guide not found" };
  return {
    title: `Install Work OS for ${guide.label}`,
    description: `Important security warnings and installation steps for the Work OS ${guide.label} companion.`,
    alternates: { canonical: `/downloads/thank-you/${guide.platform}` },
    robots: { index: false, follow: false },
  };
}

export default async function DownloadGuidePage({ params }: { params: Promise<{ platform: string }> }) {
  const guide = downloadGuide((await params).platform);
  if (!guide) notFound();

  return (
    <SitePage current="/downloads" sunX={520}>
      <Suspense fallback={null}><GuideChannelSync /></Suspense>
      <div className={`${page.shell} ${styles.guide}`}>
        <div className={styles.head}>
          <p><Link className={page.crumbs} href="/downloads"><span aria-hidden="true">← </span>All downloads</Link></p>
          <GuidePlatformSwitch current={guide.platform} />
        </div>
        <header className={styles.title}>
          <h1 className={page.title}>
            <span className={page.line}><span data-hero-line>Install on <em><PlatformMark platform={guide.platform} />{guide.label}.</em></span></span>
          </h1>
          <p>No file in your Downloads yet? <ChannelDownloadAgainLink platform={guide.platform} defaultHref={downloadHref(guide.platform)} /></p>
        </header>

        <section className={styles.warning} aria-labelledby="security-warning">
          <header className={styles.warningHead}>
            <WarningMark size={40} />
            <div><h2 id="security-warning">Read this before installing</h2><p>{guide.securityNote}</p></div>
          </header>
          <div className={styles.warningList}>
            {guide.warnings.map((warning) => (
              <article key={warning.title}>
                <h3>{warning.title}</h3>
                {warning.action ? <strong className={styles.promptAction}>{warning.action}</strong> : null}
                <p>{warning.body}</p>
              </article>
            ))}
          </div>
          <p className={styles.safety}><strong>{guide.safety}</strong></p>
        </section>

        <NightlyGuideNotice platform={guide.platform} label={guide.label} />

        <section className={styles.verify} aria-labelledby="verify-title">
          <h2 id="verify-title" className={page.heading}>First, check <em>the file.</em></h2>
          <div>
            <FileCheck platform={guide.platform} />
            <details className={styles.help}>
              <summary>Verify this download (SHA-256) yourself</summary>
              <div>
                <p>Run this in {guide.platform === "windows" ? "PowerShell" : "Terminal"}, then compare the result with the <ChannelChecksumsLink platform={guide.platform} defaultHref={`/downloads/work-os/${guide.platform}/checksums`} />.</p>
                <ChannelFileVerification platform={guide.platform} />
                <p>If they differ, do not install. Ask your IT admin. A match confirms the file, not that a malware alert is safe to ignore.</p>
              </div>
            </details>
          </div>
        </section>

        <section className={styles.install} aria-labelledby="install-steps">
          <h2 id="install-steps" className={page.heading}>Then install in three steps</h2>
          <InstallSteps platform={guide.platform} steps={guide.steps} />
        </section>

        <section className={styles.stuck} aria-labelledby="stuck-title">
          <h2 id="stuck-title" className={page.heading}>Stuck on <em>a prompt?</em></h2>
          <div>
            <p className={styles.stuckLead}>More help with security prompts</p>
            {guide.prompts.map((prompt) => (
              <details key={prompt.title} className={styles.help}>
                <summary>{prompt.title}</summary>
                <div><p>{prompt.body}</p></div>
              </details>
            ))}
            <p className={styles.support}>Still stuck? Ask your IT admin, or write to <a href="mailto:info@wrazyhq.com">info@wrazyhq.com</a>.</p>
          </div>
        </section>
      </div>
    </SitePage>
  );
}
