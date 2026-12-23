import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AgentAccessSettings, agentAccessViewDescription } from "./AgentAccessSettings";
import { SettingsPageHead, SETTINGS_TITLE_ID } from "./SettingsPageHead";
import { SettingsBlock, type SettingsPageId, type SettingsPageMeta } from "./settingsSections";
import type { PersonalSettingsProps } from "./PersonalSettings";

type SettingsContentProps = PersonalSettingsProps & {
  active: SettingsPageId;
  pages: SettingsPageMeta[];
};

/** The stage half of Settings. The Work OS sidebar is already the settings
 * index, so this component starts with the selected page title and prints the
 * page's own settings groups on one sheet beneath it.
 *
 * Session is the one page with an inline sub-view: Agent access replaces the
 * page body and title, and its back control returns to the Session summary.
 * That keeps the settings stage as the only layer; the token ledger never
 * stacks a second modal over it. */
export function SettingsContent({ active, pages, ...props }: SettingsContentProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const agentAccessBackRef = useRef<HTMLButtonElement | null>(null);
  const [agentAccessOpen, setAgentAccessOpen] = useState(false);
  const page = pages.find((entry) => entry.id === active) ?? pages[0];
  const inAgentAccess = active === "session" && agentAccessOpen;

  useEffect(() => {
    setAgentAccessOpen(false);
  }, [active]);

  useEffect(() => {
    if (agentAccessOpen) agentAccessBackRef.current?.focus();
  }, [agentAccessOpen]);

  const backToSession = () => {
    setAgentAccessOpen(false);
    window.requestAnimationFrame(() => headingRef.current?.focus());
  };

  if (!page) return null;

  return <section className="settings-content-page" aria-labelledby={SETTINGS_TITLE_ID}>
    <SettingsPageHead
      page={page}
      headingRef={headingRef}
      {...(inAgentAccess ? {
        title: "Agent access",
        description: agentAccessViewDescription(props.agentAccessSurface),
        lead: <button ref={agentAccessBackRef} type="button" className="settings-view-back" onClick={backToSession}>
          <ArrowLeft size={15} aria-hidden /> Back to Session
        </button>,
      } : {})}
    />
    <div className="settings-content-body">
      {inAgentAccess
        ? <AgentAccessSettings
          surface={props.agentAccessSurface}
          apiBase={props.sessionApiBase}
          adminEnabled={props.adminAgentApiEnabled !== false}
        />
        : page.blocks.map((block) => <SettingsBlock key={block} block={block} {...props} onManageAgentAccess={() => setAgentAccessOpen(true)} />)}
    </div>
  </section>;
}
