import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Cable, Check, GitBranch, Search } from "lucide-react";
import { useNotifications } from "../NotificationFlyouts";
import {
  adminKeys,
  ADMIN_STALE_MS,
  connectGithubRepo,
  disconnectGithubRepo,
  fetchConnections,
  fetchGhlActors,
  fetchGhlStatus,
  fetchGhlUsers,
  fetchGithubActors,
  fetchGithubRepos,
  mapGhlActor,
  mapGithubActor,
  normalizeConnections,
  normalizeGhlActors,
  normalizeGhlStatus,
  normalizeGhlUsers,
  normalizeGithubActors,
  normalizeGithubRepos,
  relativeTime,
  statusLabel,
} from "./data";
import { PersonPrint } from "./DispatchArt";
import { ExitMotion } from "./ExitMotion";
import { Picker } from "./Picker";
import { isAutomationLogin, type EvidencePerson } from "./evidenceModel";
import { AdminButton, AdminRowsSkeleton, Drawer, Notice } from "./ui";

const PAGE = 12;
const plural = (count: number, one: string) => `${count.toLocaleString("en-US")} ${one}${count === 1 ? "" : "s"}`;

/** Accounts still waiting for a person. Bots are counted apart: they are never
 * offered one. */
export function useUnmappedAccounts() {
  const github = useQuery({ queryKey: adminKeys.githubActors(), queryFn: fetchGithubActors, select: normalizeGithubActors, staleTime: ADMIN_STALE_MS });
  const ghl = useQuery({ queryKey: adminKeys.ghlActors(), queryFn: fetchGhlActors, select: normalizeGhlActors, staleTime: ADMIN_STALE_MS });
  const actors = github.data?.actors ?? [];
  const people = actors.filter((actor) => !isAutomationLogin(actor.login));
  const bots = actors.filter((actor) => isAutomationLogin(actor.login));
  const ghlActors = ghl.data?.actors ?? [];
  return { github, ghl, people, bots, ghlActors, waiting: people.length + ghlActors.length };
}

type Account = { key: string; name: string; detail: string; value: string; suggested: boolean; mapLabel: string; ready: boolean; map: (personId: string) => void };

function MappingQueue({ accounts, people, pending, onChoose }: { accounts: Account[]; people: EvidencePerson[]; pending: boolean; onChoose: (key: string, personId: string) => void }) {
  const [limit, setLimit] = useState(PAGE);
  const options = [{ value: "", label: "Select a person" }, ...people.map((person) => ({ value: person.id, label: person.name, hint: person.role ?? undefined, lead: <PersonPrint personId={person.id} name={person.name} /> }))];
  return <>
    <ul className="cf-accounts">
      {accounts.slice(0, limit).map((account) => (
        <li key={account.key}>
          <span><b>{account.name}</b><small>{account.detail}</small></span>
          <div>
            <Picker ariaLabel={account.mapLabel} searchLabel="Find a person" value={account.value} options={options} onChange={(personId) => onChoose(account.key, personId)} />
            <AdminButton variant="primary" disabled={!account.value || !account.ready || pending} onClick={() => account.map(account.value)}>Map &amp; backfill</AdminButton>
          </div>
          {account.suggested ? <small className="cf-suggested">Suggested from the employee’s GitHub username</small> : null}
        </li>
      ))}
    </ul>
    {accounts.length > limit ? <button type="button" className="cf-more" onClick={() => setLimit((now) => now + PAGE)}>Show {Math.min(PAGE, accounts.length - limit)} more of {accounts.length}</button> : null}
  </>;
}

function Provider({ source, icon: Icon, name, state, on, facts, children }: { source: string; icon: typeof Cable; name: string; state: string; on: boolean; facts: Array<[string, ReactNode]>; children: ReactNode }) {
  return (
    <section className="cf-provider" aria-label={name}>
      <header>
        <span className="cf-glyph" data-source={source}><Icon size={19} aria-hidden /></span>
        <h2>{name}</h2>
        <span className="cf-state" data-on={on || undefined}>{on ? <Check size={13} aria-hidden /> : null}{state}</span>
      </header>
      <dl className="dk-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {children}
    </section>
  );
}

/** Where evidence comes from, and which provider accounts still need a person.
 * Tokens and webhook secrets stay on the server. */
export default function EvidenceConnections({ people }: { people: EvidencePerson[] }) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const [reposOpen, setReposOpen] = useState(false);
  const [namesAsked, setNamesAsked] = useState(false);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<string | null>(null);
  const unmapped = useUnmappedAccounts();
  const connections = useQuery({ queryKey: adminKeys.connections(), queryFn: fetchConnections, select: normalizeConnections, staleTime: ADMIN_STALE_MS });
  const active = (provider: string) => (connections.data?.connections ?? []).find((row) => row.provider === provider && row.active !== false) ?? null;
  const mapped = (provider: string) => (connections.data?.accounts ?? []).filter((row) => row.provider === provider && row.person_id && (provider !== "ghl" || row.verified === true)).length;
  const github = active("github");
  const ghl = active("ghl");
  const ghlStatus = useQuery({ queryKey: adminKeys.ghlStatus(), queryFn: fetchGhlStatus, select: normalizeGhlStatus, staleTime: ADMIN_STALE_MS, enabled: !!ghl });
  const ghlUsers = useQuery({ queryKey: adminKeys.ghlUsers(), queryFn: fetchGhlUsers, select: normalizeGhlUsers, staleTime: ADMIN_STALE_MS, enabled: namesAsked });
  const users = new Map((ghlUsers.data?.users ?? []).map((user) => [user.id, user]));

  const mappedMessage = (label: string, attributed?: number) => `${label} is mapped and verified.${attributed ? ` ${plural(attributed, "earlier event")} attributed.` : ""}`;
  const refresh = (...keys: ReadonlyArray<readonly unknown[]>) => { for (const queryKey of [...keys, adminKeys.connections(), adminKeys.evidence({})]) void queryClient.invalidateQueries({ queryKey }); };
  const mapGithub = useMutation({
    mutationFn: (input: Parameters<typeof mapGithubActor>[0] & { label: string }) => mapGithubActor(input),
    onMutate: () => setReceipt(null),
    onSuccess: (result, variables) => {
      const message = mappedMessage(variables.label, result.attributed);
      setReceipt(message);
      notifications.success(message, "Account mapped");
      refresh(adminKeys.githubActors());
    },
  });
  const mapGhl = useMutation({
    mutationFn: (input: Parameters<typeof mapGhlActor>[0] & { label: string }) => mapGhlActor(input),
    onMutate: () => setReceipt(null),
    onSuccess: (result, variables) => {
      const message = mappedMessage(variables.label, result.attributed);
      setReceipt(message);
      notifications.success(message, "GHL account mapped");
      refresh(adminKeys.ghlActors(), adminKeys.ghlUsers());
    },
  });
  const choose = (key: string, personId: string) => setChosen((now) => ({ ...now, [key]: personId }));

  if (connections.isPending) return <div className="cf-provider"><AdminRowsSkeleton label="Loading provider connections" rows={5} /></div>;
  if (connections.isLoadingError) return <div className="cf-empty" role="alert"><h2>Couldn’t load connections</h2><p>{connections.error.message}</p><AdminButton onClick={() => void connections.refetch()}>Retry</AdminButton></div>;

  const seen = (events: number, lastSeen: string | null, title?: string) => `${plural(events, "event")} · last ${relativeTime(lastSeen)}${title ? ` · ${title}` : ""}`;
  const githubWorkspace = github?.external_workspace_id ? String(github.external_workspace_id) : null;
  const githubAccounts: Account[] = unmapped.people.map((actor) => {
    const key = `github:${actor.key}`;
    const id = actor.id ?? actor.login;
    const name = actor.login ?? (actor.id ? `GitHub id ${actor.id}` : "Unmapped GitHub account");
    const value = chosen[key] ?? actor.suggestion?.personId ?? "";
    return {
      key, name, value, ready: !!githubWorkspace && !!id,
      detail: seen(actor.events, actor.lastSeen, actor.titles[0]),
      suggested: !!actor.suggestion && value === actor.suggestion.personId,
      mapLabel: `Map ${actor.login ?? actor.id ?? "GitHub account"} to a person`,
      map: (personId) => { if (githubWorkspace && id) mapGithub.mutate({ workspace: githubWorkspace, externalAccountId: id, personId, login: actor.login, label: actor.login ?? id }); },
    };
  });
  const ghlWorkspace = ghl?.external_workspace_id ? String(ghl.external_workspace_id) : null;
  const ghlAccounts: Account[] = unmapped.ghlActors.map((actor) => {
    const key = `ghl:${actor.actorId}`;
    const user = users.get(actor.actorId);
    return {
      key, suggested: false, ready: !!ghlWorkspace,
      name: user?.name ?? `GHL user ${actor.actorId}`,
      detail: `${user?.email ?? actor.actorId} · ${seen(actor.events, actor.lastSeen, actor.titles[0])}`,
      value: chosen[key] ?? actor.mappedPersonId ?? "",
      mapLabel: `Map ${actor.actorId} to a person`,
      map: (personId) => { if (ghlWorkspace) mapGhl.mutate({ workspace: ghlWorkspace, externalAccountId: actor.actorId, personId, label: user?.name ?? actor.actorId }); },
    };
  });
  const totals = unmapped.github.data?.totals;
  const receiver = unmapped.github.data?.configuration.webhookReceiverReady;
  const botEvents = unmapped.bots.reduce((sum, actor) => sum + actor.events, 0);
  return (
    <div className="cf-connections">
      {receipt ? <Notice tone="ok">{receipt}</Notice> : null}
      <div className="cf-providers">
        <Provider source="github" icon={GitBranch} name="GitHub" on={!!github} state={github ? "Connected" : "Not connected"} facts={[
          ["Workspace", githubWorkspace ? <code>{githubWorkspace}</code> : "—"],
          ["Mapped accounts", mapped("github")],
          ["Webhook receiver", receiver === undefined ? "—" : receiver ? "Ready" : "Not configured"],
          ["Last event", totals?.lastEventAt ? relativeTime(totals.lastEventAt) : "None yet"],
        ]}>
          <p className="cf-note">{github ? "Pushes, pull requests, reviews, workflow runs, deployments and issues." : "Connect the organization’s webhook so commits, pull requests, reviews and workflow runs become evidence."}</p>
          <AdminButton disabled={!github} onClick={() => setReposOpen(true)}>Manage repositories</AdminButton>
        </Provider>
        <Provider source="ghl" icon={Cable} name="GoHighLevel" on={!!ghl} state={ghl ? "Connected" : "Not connected"} facts={[
          ["Location", ghlWorkspace ? <code>{ghlWorkspace}</code> : "—"],
          ["Mapped accounts", mapped("ghl")],
          ["Sync", !ghl ? "—" : ghlStatus.data ? statusLabel(ghlStatus.data.state) : ghlStatus.error ? "Unavailable" : "Checking…"],
          ["Last sync", ghlStatus.data?.lastSyncedAt ? relativeTime(ghlStatus.data.lastSyncedAt) : "—"],
        ]}>
          {ghlStatus.data?.coverage.length ? <p className="cf-note">Coverage: {ghlStatus.data.coverage.map((entry) => `${entry.kind} ${entry.state}`).join(" · ")}</p> : null}
          {ghlStatus.error ? <Notice tone="warn" action={<AdminButton onClick={() => void ghlStatus.refetch()}>Retry</AdminButton>}>{(ghlStatus.error as Error).message}</Notice> : null}
          <p className="cf-note">{ghl ? "Read-only polling for calls, messages, email, appointments and CRM activity. Shared, automated and assigned-only records stay context, never personal work." : "Connect the GoHighLevel location through the protected server credential to bring in calls, messages, email and CRM activity."}</p>
        </Provider>
      </div>

      <section className="cf-mapping" aria-label="Unmapped GitHub accounts">
        <header><h2>Unmapped GitHub accounts</h2>{githubAccounts.length ? <span>{githubAccounts.length}</span> : null}</header>
        {unmapped.github.isPending ? <AdminRowsSkeleton label="Loading GitHub accounts" rows={2} /> : unmapped.github.isLoadingError ? <Notice tone="err" action={<AdminButton onClick={() => void unmapped.github.refetch()}>Retry</AdminButton>}>{unmapped.github.error.message}</Notice> : <>
          <p className="cf-note">{githubAccounts.length ? `${plural(totals?.unattributedEvents ?? 0, "event")} not credited to anyone. Mapping an account also attributes its earlier events.` : unmapped.bots.length ? "Only automation accounts are unmapped, so nothing is waiting for a person." : "Every GitHub account with evidence has a person."}</p>
          {githubAccounts.length ? <MappingQueue accounts={githubAccounts} people={people} pending={mapGithub.isPending} onChoose={choose} /> : null}
          {unmapped.bots.length ? (
            <p className="cf-bots"><Bot size={16} aria-hidden /><span><b>Automation</b> · {plural(unmapped.bots.length, "account")}, {plural(botEvents, "event")}: {unmapped.bots.slice(0, 3).map((actor) => actor.login ?? actor.id).join(", ")}{unmapped.bots.length > 3 ? ` and ${unmapped.bots.length - 3} more` : ""}. Bots are never mapped to a person.</span></p>
          ) : null}
        </>}
        {mapGithub.error ? <Notice tone="err">{(mapGithub.error as Error).message}</Notice> : null}
      </section>

      {ghl || ghlAccounts.length ? (
        <section className="cf-mapping" aria-label="Unmapped GHL accounts">
          <header><h2>Unmapped GHL accounts</h2>{ghlAccounts.length ? <span>{ghlAccounts.length}</span> : null}
            {ghlAccounts.length && !ghlUsers.data ? <AdminButton disabled={ghlUsers.isFetching} onClick={() => { if (namesAsked) void ghlUsers.refetch(); else setNamesAsked(true); }}>{ghlUsers.isFetching ? "Loading GHL names…" : "Load GHL names"}</AdminButton> : null}
          </header>
          {unmapped.ghl.isPending ? <AdminRowsSkeleton label="Loading GHL accounts" rows={2} /> : unmapped.ghl.isLoadingError ? <Notice tone="err" action={<AdminButton onClick={() => void unmapped.ghl.refetch()}>Retry</AdminButton>}>{unmapped.ghl.error.message}</Notice> : <>
            <p className="cf-note">{ghlAccounts.length ? "Mapping backfills only eligible outbound and manual activity. Inbound, API and automation records stay context." : "Every GoHighLevel account with eligible evidence has a person."}</p>
            {ghlUsers.error ? <Notice tone="err">{(ghlUsers.error as Error).message}</Notice> : null}
            {ghlAccounts.length ? <MappingQueue accounts={ghlAccounts} people={people} pending={mapGhl.isPending} onChoose={choose} /> : null}
          </>}
          {mapGhl.error ? <Notice tone="err">{(mapGhl.error as Error).message}</Notice> : null}
        </section>
      ) : null}

      <p className="cf-soon"><span>Other providers</span><b>Coming soon</b></p>
      <p className="cf-foot"><span>Provider tokens and webhook secrets never reach this window.</span></p>
      <Repositories open={reposOpen} onClose={() => setReposOpen(false)} />
    </div>
  );
}

function Repositories({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const [search, setSearch] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const repos = useQuery({ queryKey: adminKeys.githubRepos(), queryFn: fetchGithubRepos, select: normalizeGithubRepos, staleTime: ADMIN_STALE_MS, enabled: open });
  const done = (message: string, title: string) => {
    void queryClient.invalidateQueries({ queryKey: adminKeys.githubRepos() });
    setReceipt(message);
    notifications.success(message, title);
  };
  const connect = useMutation({
    mutationFn: connectGithubRepo,
    onMutate: () => setReceipt(null),
    onSuccess: (result, repo) => {
      const adopted = (result as { adopted?: unknown } | null)?.adopted === true;
      done(adopted ? `An existing webhook for “${repo}” was aligned with this deployment.` : `A Work OS webhook was created for “${repo}”.`, adopted ? "Webhook adopted" : "Repository connected");
    },
  });
  const disconnect = useMutation({
    mutationFn: disconnectGithubRepo,
    onMutate: () => setReceipt(null),
    onSuccess: (_result, repo) => { setRemoving(null); done(`The Work OS webhook for “${repo}” was removed.`, "Repository removed"); },
  });
  const data = repos.data;
  const connected = new Set((data?.connectedRepos ?? []).map((repo) => repo.full_name));
  const needle = search.trim().toLowerCase();
  const listed = (data?.repos ?? []).filter((repo) => repo.full_name.toLowerCase().includes(needle));
  const busy = connect.isPending || disconnect.isPending;
  const error = (connect.error ?? disconnect.error) as Error | null;
  return (
    <Drawer open={open} onClose={onClose} title="GitHub repositories" subtitle={data?.organization ? `Organization ${data.organization}` : "Repository webhooks"} width={600} backdropClassName="dk-panel cf-panel is-plain">
      {repos.isPending ? <AdminRowsSkeleton label="Loading GitHub repositories" rows={5} /> : repos.isLoadingError ? <Notice tone="err" action={<AdminButton onClick={() => void repos.refetch()}>Retry</AdminButton>}>{repos.error.message}</Notice> : (
        <>
          {receipt ? <Notice tone="ok">{receipt}</Notice> : null}
          {error ? <Notice tone="err">{error.message}</Notice> : null}
          {data?.configuration.repositoryManagementReady ? <>
            <label className="dk-search"><Search size={16} aria-hidden /><input type="search" value={search} aria-label="Search repositories" placeholder="Search repositories" autoComplete="off" onChange={(event) => setSearch(event.target.value)} /></label>
            <p className="cf-note" role="status">{connected.size} of {data.repos.length} connected{needle ? ` · ${listed.length} shown` : ""}</p>
            <ul className="cf-accounts">
              {listed.map((repo) => (
                <li key={repo.full_name}>
                  <span><b>{repo.full_name}</b><small>{repo.private ? "Private" : "Public"} · default {repo.default_branch} · pushed {repo.pushed_at ? relativeTime(repo.pushed_at) : "—"}</small></span>
                  <div>
                    {!connected.has(repo.full_name) ? <AdminButton disabled={busy} ariaLabel={`Connect ${repo.full_name}`} onClick={() => connect.mutate(repo.full_name)}>{connect.isPending && connect.variables === repo.full_name ? "Connecting…" : "Connect"}</AdminButton>
                      : removing === repo.full_name ? <>
                        <AdminButton variant="ghost" disabled={busy} onClick={() => setRemoving(null)}>Keep</AdminButton>
                        <AdminButton variant="danger" disabled={busy} ariaLabel={`Remove the webhook for ${repo.full_name}`} onClick={() => disconnect.mutate(repo.full_name)}>{disconnect.isPending ? "Removing…" : "Remove webhook"}</AdminButton>
                      </> : <><span className="cf-state" data-on><Check size={13} aria-hidden />Connected</span><AdminButton variant="ghost" disabled={busy} ariaLabel={`Remove ${repo.full_name}`} onClick={() => setRemoving(repo.full_name)}>Remove</AdminButton></>}
                  </div>
                  {removing === repo.full_name ? <small className="cf-suggested">New events from this repository stop arriving. Evidence already filed stays.</small> : null}
                </li>
              ))}
            </ul>
            {!listed.length ? <p className="cf-note">{needle ? "No repository matches that search." : "GitHub returned no repositories for this organization."}</p> : null}
          </> : <>
            <Notice tone="warn">{data?.configuration.reason ?? "Repository management is not configured; add repo webhooks manually."}</Notice>
            <dl className="dk-facts">
              <div><dt>Webhook endpoint</dt><dd><code>{data?.webhookUrl || "—"}</code></dd></div>
              <div><dt>Connected</dt><dd>{connected.size} {connected.size === 1 ? "repository" : "repositories"}{connected.size ? <small>{[...connected].join(", ")}</small> : null}</dd></div>
            </dl>
          </>}
        </>
      )}
      <ExitMotion layer=".admin-drawer-backdrop" duration={160} />
    </Drawer>
  );
}
