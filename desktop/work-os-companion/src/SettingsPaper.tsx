import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Command,
  Menu,
  Moon,
  Search,
  Sun,
  X,
  Play,
  Square,
  Monitor,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  Mic,
  Power,
  RefreshCw,
  Layers,
  Users,
  Plus,
} from "lucide-react";
import mark from "./assets/work-os-mark.png";
import {
  adminSettingsPages,
  type AdminSettingsPageId as Page,
} from "./AdminSettingsWorkspace";
import { SETTINGS_PAGES, type SettingsNavPage } from "./settingsSections";
import { filterSettingsPages } from "./settingsNavigation";
import { RECAP_VOICE_OPTIONS } from "./recapSpeech";
import "./styles/settings-paper.css";

const designs = ["Folio", "Tabs", "Dial"];
const q = new URLSearchParams(location.search);
const roster = [
  "Amara Okafor",
  "Ben Sato",
  "Chloe Marin",
  "Daniel Osei",
  "Elif Kaya",
  "Studio demo",
];
const features = [
  ["Employee workspace", "Plans, updates and end-of-day reports."],
  ["Desktop companion", "Device sessions and desktop updates."],
  ["Screenshot summaries", "Summarize activity from Worktivity."],
  ["GitHub evidence", "Include commits, pull requests and reviews."],
  ["GoHighLevel evidence", "Include opportunities and appointments."],
  ["SEO mission control", "Show SEO tools in the console."],
  ["Voice input & output", "Record updates and listen to recaps."],
];
const profiles = [
  "Identity",
  "Region & time",
  "Schedule",
  "Privacy",
  "Work profile",
];
const groups = (p: SettingsNavPage) => p.group || "App";
const workspace = (p: SettingsNavPage) =>
  ["Workspace", "Integrations"].includes(p.group);
const pagesFor = (admin: boolean): SettingsNavPage<Page>[] =>
  admin ? adminSettingsPages(!q.has("unmapped"), true) : SETTINGS_PAGES;
type Dialog = {
  title: string;
  body: string;
};
function Emblem({ page, number }: { page: SettingsNavPage; number: number }) {
  return (
    <div className="sp-emblem" aria-hidden>
      <svg viewBox="-90 -90 180 180">
        {Array.from({ length: 44 }, (_, i) => (
          <ellipse
            key={i}
            rx={80}
            ry={27 + (number % 5) * 4}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            transform={`rotate(${(i * 180) / 44})`}
          />
        ))}
        <circle
          r="39"
          fill="var(--stamp)"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
      <page.icon size={36} strokeWidth={1.7} />
    </div>
  );
}
export default function SettingsPaper() {
  const [admin, setAdmin] = useState(q.has("admin"));
  const [design, setDesign] = useState(
    designs.find((d) => d.toLowerCase() === q.get("paper")) || "Folio",
  );
  const pages = pagesFor(admin);
  const [id, setId] = useState<Page>(
    () => pages.find((p) => p.id === q.get("page"))?.id || "general",
  );
  const page = pages.find((p) => p.id === id)!;
  const [values, set] = useState<Record<string, string>>({
    Theme: q.get("theme") === "dark" ? "Dark" : "Light",
  });
  const get = (key: string, fallback = "") => values[key] ?? fallback;
  function put(key: string, val: string) {
    set((old) => ({ ...old, [key]: val }));
  }
  const [search, query] = useState("");
  const [modal, open] = useState<Dialog | null>(null);
  const [profile, tab] = useState(profiles[0]);
  const [teams, setTeams] = useState(["Design", "Engineering", "Operations"]);
  const [newTeam, typeTeam] = useState("");
  const [saved, save] = useState("All active employees");
  const [notice, tell] = useState("");
  const [themeSystem, system] = useState(
    matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const [playing, play] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const dark =
    get("Theme") === "Dark" || (get("Theme") === "System" && themeSystem);
  const term = search.trim().toLowerCase();
  const rank = (p: SettingsNavPage) =>
    p.label.toLowerCase() === term
      ? 0
      : p.label.toLowerCase().startsWith(term)
        ? 1
        : 2;
  const results = filterSettingsPages(pages, search)
    .slice()
    .sort((a, b) => rank(a) - rank(b));
  const sections = [...new Set(pages.map(groups))];
  const scoped = pages.filter((p) => workspace(p) === workspace(page));
  const destinations = useRef<{ personal: Page; workspace: Page }>({
    personal: "general",
    workspace: "workspace-status",
  });
  const selectedLink = useRef<HTMLButtonElement>(null);
  const name = get("Display name", "David Zahemen").trim() || "Your profile";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => Array.from(n)[0])
    .join("");
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    const update = () => system(m.matches);
    m.addEventListener("change", update);
    const shortcut = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !dialog.current?.open
      ) {
        e.preventDefault();
        find();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => {
      m.removeEventListener("change", update);
      window.removeEventListener("keydown", shortcut);
      audio.current?.pause();
    };
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("paper", design.toLowerCase());
    url.searchParams.set("page", id);
    if (admin) url.searchParams.set("admin", "1");
    else url.searchParams.delete("admin");
    history.replaceState(null, "", url);
  }, [design, admin, id]);
  useEffect(() => {
    if (!notice) return;
    const h = setTimeout(() => tell(""), 2300);
    return () => clearTimeout(h);
  }, [notice]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  useEffect(() => {
    audio.current?.pause();
    audio.current = null;
    play("");
    pane.current?.scrollTo(0, 0);
    destinations.current[workspace(page) ? "workspace" : "personal"] = id;
    selectedLink.current?.scrollIntoView({ block: "nearest" });
  }, [id, admin, design]);
  function find() {
    menu.current?.showModal();
    menu.current?.scrollTo(0, 0);
    menu.current?.querySelector("input")?.focus();
  }
  function go(next: Page) {
    setId(next);
    query("");
    menu.current?.close();
    requestAnimationFrame(() =>
      heading.current?.focus({ preventScroll: true }),
    );
  }
  function role(next: boolean) {
    setAdmin(next);
    go(pagesFor(next).some((p) => p.id === id) ? id : "general");
  }
  function choose(
    label: string,
    opts: string[],
    fallback = opts[0],
    key = label,
  ) {
    return (
      <div className="sp-pills" role="group" aria-label={label}>
        {opts.map((o) => (
          <button
            key={o}
            aria-pressed={get(key, fallback) === o}
            onClick={() => put(key, o)}
          >
            {o}
          </button>
        ))}
      </div>
    );
  }
  function toggle(label: string, on = true, key = label, disabled = false) {
    const value = get(key, on ? "on" : "off") === "on";
    return (
      <button
        className="sp-switch"
        role="switch"
        disabled={disabled}
        aria-label={label}
        aria-checked={value}
        onClick={() => put(key, value ? "off" : "on")}
      >
        <span />
      </button>
    );
  }
  function row(
    title: string,
    detail: string,
    control: ReactNode,
    icon?: ReactNode,
  ) {
    return (
      <div className="sp-row" key={title}>
        {icon && <div className="sp-symbol">{icon}</div>}
        <div className="sp-name">
          <strong>{title}</strong>
          {detail && <small>{detail}</small>}
        </div>
        <div className="sp-control">{control}</div>
      </div>
    );
  }
  function section(title: string, ...items: ReactNode[]) {
    return (
      <section key={title}>
        <h3>{title}</h3>
        <div>{items}</div>
      </section>
    );
  }
  function action(label: string, run: () => void) {
    return (
      <button className="sp-action" onClick={run}>
        {label}
        <ArrowUpRight size={15} />
      </button>
    );
  }
  function info(label: string, title: string, body: string) {
    return action(label, () => open({ title, body }));
  }
  function field(label: string, initial: string) {
    return row(
      label,
      "",
      <input
        aria-label={label}
        value={get(label, initial)}
        onChange={(e) => put(label, e.target.value)}
      />,
    );
  }
  function select(label: string, options: string[], initial = options[0]) {
    return (
      <select
        aria-label={label}
        value={get(label, initial)}
        onChange={(e) => put(label, e.target.value)}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  }
  function person(n: string, i: number, ctrl: ReactNode, detail = "") {
    return row(
      n,
      detail,
      ctrl,
      <span data-ink={i % 4}>
        {n
          .split(" ")
          .map((a) => a[0])
          .join("")}
      </span>,
    );
  }
  function listen(key: string, path: string) {
    audio.current?.pause();
    audio.current = null;
    if (playing === key) {
      play("");
      return;
    }
    const a = new Audio(path);
    audio.current = a;
    play(key);
    a.onended = () => {
      if (audio.current === a) play("");
    };
    void a.play().catch(() => {
      if (audio.current === a) {
        play("");
        tell("Audio unavailable on this device.");
      }
    });
  }
  const updateChannel = row(
    "Release channel",
    "Choose which builds you receive.",
    choose("Release channel", ["Stable", "Nightly"]),
    <Layers />,
  );
  const checkUpdate = row(
    "Desktop updates",
    "Sample build · up to date",
    info(
      "Check now",
      "Desktop updates",
      "This sample shows the current build. No update check was sent.",
    ),
    <RefreshCw />,
  );
  const follows = get("Follow", "All active employees");
  const selected = roster.filter((n) => get("follow" + n) === "on");
  const summary =
    follows === "Selected" ? selected.join(", ") || "No recap alerts" : follows;
  const recipients = (
    saved === "All active employees"
      ? roster
      : roster.filter((n) => saved.split(", ").includes(n))
  ).filter((n) => get(n + " active", "on") === "on");
  const profilePanels = [
    [
      field("Display name", "David Zahemen"),
      row("Email", "Signed-in account", "david@example.com"),
      row(
        "Connected accounts",
        "GitHub · Worktivity",
        info(
          "View",
          "Connected accounts",
          "GitHub and Worktivity are linked in this sample. Account mapping is managed by your workspace.",
        ),
      ),
    ],
    [
      row(
        "Time zone",
        "",
        select("Time zone", ["Accra · GMT", "London", "New York", "Tokyo"]),
      ),
      row("Time format", "", choose("Time format", ["12-hour", "24-hour"])),
      row("Week starts on", "", choose("Week starts on", ["Monday", "Sunday"])),
    ],
    [
      row(
        "Work arrangement",
        "",
        select("Work arrangement", [
          "Fixed hours",
          "Flexible hours",
          "Flexible days",
        ]),
      ),
      row(
        "Workdays",
        "",
        <div className="sp-days">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
            <button
              key={d}
              aria-pressed={get(d, i < 5 ? "1" : "0") === "1"}
              onClick={() =>
                put(d, get(d, i < 5 ? "1" : "0") === "1" ? "0" : "1")
              }
            >
              {d}
            </button>
          ))}
        </div>,
      ),
      row(
        "Desktop check-ins",
        "Show check-ins when due.",
        toggle("Desktop check-ins"),
      ),
    ],
    [
      field("Excluded apps and domains", "private.example"),
      row(
        "Notifications",
        "Reminders on this device.",
        toggle("Notifications"),
      ),
    ],
    [
      field("Role title", "Product designer"),
      row(
        "Work scope",
        "",
        select("Work scope", ["Design", "Engineering", "Operations", "Custom"]),
      ),
      row(
        "Voice updates",
        "Use voice notes as drafts.",
        toggle("Voice updates"),
      ),
    ],
  ];
  function content() {
    switch (id) {
      case "general":
        return (
          <>
            {section(
              "This device",
              row(
                "Start with Windows",
                "Open quietly in the tray when you sign in.",
                toggle("Start with Windows"),
                <Power />,
              ),
              row(
                "Sound feedback",
                "Play a tone for confirmations and Otto replies.",
                toggle("Sound feedback", false),
                <Volume2 />,
              ),
              row(
                "Hold to talk",
                "Hold Ctrl + M to record a voice update.",
                toggle("Hold to talk"),
                <Mic />,
              ),
            )}
            {section(
              "Updates",
              row(
                "Automatic checks",
                "Look for updates when Work OS opens.",
                toggle("Automatic checks"),
                <RefreshCw />,
              ),
              updateChannel,
              row(
                "Installed build",
                "Sample version · 0.5.73",
                action("About Work OS", () => go("about")),
              ),
            )}
          </>
        );
      case "profile":
        return (
          <>
            <div className="sp-profile">
              <b>{initials}</b>
              <div>
                <strong>{name}</strong>
                <small>{get("Role title", "Product designer")}</small>
              </div>
            </div>
            <div className="sp-tabs">
              {profiles.map((p) => (
                <button
                  key={p}
                  aria-pressed={p === profile}
                  onClick={() => tab(p)}
                >
                  {p}
                </button>
              ))}
            </div>
            {section(profile, ...profilePanels[profiles.indexOf(profile)])}
          </>
        );
      case "appearance":
        return (
          <>
            {section(
              "Theme",
              <div className="sp-themes" key="themes">
                {["Light", "Dark", "System"].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={get("Theme") === v}
                    onClick={() => put("Theme", v)}
                  >
                    <div data-theme-card={i}>
                      <i />
                      <i />
                      <i />
                    </div>
                    <span>
                      {i === 0 ? <Sun /> : i === 1 ? <Moon /> : <Monitor />}
                      {v}
                      {get("Theme") === v && <Check />}
                    </span>
                  </button>
                ))}
              </div>,
            )}
            {section(
              "Scale",
              row(
                "Text size",
                "Medium makes reading text 15% larger.",
                choose("Text size", ["Small", "Medium"]),
              ),
              row(
                "Mascot size",
                "Otto’s size in the companion.",
                choose("Mascot size", ["Small", "Large"], "Large"),
                <span
                  style={{
                    fontSize: get("Mascot size", "Large") === "Small" ? 14 : 22,
                  }}
                >
                  ✳
                </span>,
              ),
            )}
          </>
        );
      case "voice":
        return section(
          "Otto’s voice",
          <div key="voices" className="sp-voices">
            {RECAP_VOICE_OPTIONS.map(({ id: key, label, sample }, i) => (
              <div key={key} data-ink={i}>
                <button
                  aria-label={(playing === key ? "Stop " : "Play ") + label}
                  onClick={() => listen(key, sample)}
                >
                  {playing === key ? <Square /> : <Play />}
                </button>
                <div className="sp-wave" aria-hidden>
                  {Array.from({ length: 23 }, (_, j) => (
                    <i
                      key={j}
                      style={{
                        height:
                          6 +
                          Math.abs(
                            Math.sin(j * 0.5 + i) * Math.cos(j * 0.2 + i),
                          ) *
                            38,
                      }}
                    />
                  ))}
                </div>
                <button
                  aria-pressed={get("Voice", "Kore") === key}
                  onClick={() => put("Voice", key)}
                >
                  {label}
                  {get("Voice", "Kore") === key && <Check />}
                </button>
              </div>
            ))}
          </div>,
        );
      case "workday":
        return section(
          "Daily routine",
          row(
            "Scheduled check-ins",
            "Otto shows a prompt when a check-in is due.",
            get("Desktop check-ins", "on") === "on" ? "On" : "Off",
          ),
          row(
            "Work schedule",
            "Check-ins and expected workdays.",
            action("Edit schedule", () => {
              tab("Schedule");
              go("profile");
            }),
          ),
          row(
            "Evidence",
            "Output records are hidden in this sample.",
            "Hidden",
          ),
        );
      case "session":
        return section(
          "Account access",
          row("Offline updates", "Changes waiting to sync.", "0 pending"),
          row(
            "Agent access",
            "1 active · 1 inactive",
            info(
              "Manage",
              "Agent access",
              "Planning assistant · Active\nReporting assistant · Inactive\n\nThis sample contains no real access keys.",
            ),
          ),
          row(
            "Account session",
            "david@example.com",
            info(
              "Sign out",
              "Sign out of this device?",
              "Signing out would end your session on this device. This preview keeps you signed in.",
            ),
          ),
        );
      case "otto":
        return section(
          "Work memory",
          row(
            "Confirmed facts",
            "Otto uses these to personalize suggestions.",
            info(
              "View facts",
              "Confirmed facts",
              "You work in design.\nYou prefer concise task summaries.",
            ),
          ),
          get("suggestion")
            ? row(
                "Suggestion reviewed",
                get("suggestion"),
                action("Undo", () => put("suggestion", "")),
              )
            : row(
                "Suggested memory",
                "You prefer an afternoon design review.",
                <div className="sp-inline">
                  {["Dismiss", "Keep"].map((v) => (
                    <button
                      className="sp-action"
                      key={v}
                      onClick={() =>
                        put(
                          "suggestion",
                          v === "Keep"
                            ? "Kept in this preview"
                            : "Dismissed in this preview",
                        )
                      }
                    >
                      {v}
                    </button>
                  ))}
                </div>,
              ),
        );
      case "guides":
        return section(
          "Getting started",
          row(
            "Show page guides",
            "Open a guide the first time you visit a page.",
            toggle("Show page guides"),
          ),
          row(
            "Workspace tour",
            admin
              ? "Overview, People and EOD Review."
              : "My Day, Tasks and EOD Review.",
            info(
              "Preview tour",
              "Workspace tour",
              admin
                ? "Start in Overview. Open People to review concerns, then EOD Review to read reports."
                : "Start in My Day. Organize your plan in Tasks and finish the day in EOD Review.",
            ),
          ),
        );
      case "diagnostics":
        return section(
          "Troubleshooting",
          row(
            "Diagnostics window",
            "Open the troubleshooting tools.",
            info(
              "Inspect",
              "Sample events",
              "09:00 · Desktop started\n09:01 · Preferences loaded\n09:01 · Sync complete",
            ),
          ),
          row(
            "Export diagnostics",
            "Save a ZIP of recent app events with private details removed.",
            info(
              "Preview ZIP",
              "Archive contents",
              "events.json · Recent events\nversion.txt · Build details\n\nNo files are exported in preview.",
            ),
          ),
        );
      case "reset":
        return section(
          "Personal setup",
          row(
            "Restart onboarding",
            "Clear your setup answers and run onboarding again.",
            info(
              "Reset",
              "Restart onboarding?",
              "This would clear personal setup answers. Workspace records stay intact. Nothing will be reset in preview.",
            ),
          ),
        );
      case "about":
        return section(
          "Work OS",
          row("Installed version", "Sample desktop build", "0.5.73"),
          updateChannel,
          checkUpdate,
          row(
            "What’s new",
            "Explore the Paper Trail redesign.",
            info(
              "Read notes",
              "What’s new",
              "A clearer daily plan, a new navigation sidebar and a shared home for personal and workspace settings.",
            ),
          ),
        );
      case "workspace-status":
        return section(
          "System health",
          row(
            "Workspace database",
            "Sample connection",
            "Connected",
            <ShieldCheck />,
          ),
          row(
            "Database",
            "The workspace database is up to date.",
            "Ready",
          ),
          row(
            "Provider accounts",
            "Evidence sources",
            action("Connections", () => go("connections")),
          ),
        );
      case "features":
        return section(
          "All members",
          ...features.map(([title, detail], i) =>
            row(title, detail, toggle(title, i !== 4 && i !== 5)),
          ),
        );
      case "members":
        return section(
          "Workspace access",
          ...roster.map((n, i) =>
            person(
              n,
              i,
              <div className="sp-inline">
                {select(
                  n + " role",
                  ["Employee", "Manager", "Administrator"],
                  i === 0 ? "Administrator" : "Employee",
                )}
                {toggle(n + " active")}
              </div>,
              get(n + " active", "on") === "on" ? "Active" : "Inactive",
            ),
          ),
        );
      case "insights":
        return section(
          "Who counts",
          ...roster.flatMap((n, i) =>
            get(n + " active", "on") === "off"
              ? []
              : [
                  person(
                    n,
                    i,
                    toggle("Count " + n + " in Insights", i !== 5),
                    get("Count " + n + " in Insights", i === 5 ? "off" : "on") === "on"
                      ? "Counted"
                      : "Left out",
                  ),
                ],
          ),
        );
      case "recap-follows":
        return section(
          "Inbox alerts",
          row(
            "Follow",
            "This changes alerts only. Access stays the same.",
            choose("Follow", ["All active employees", "Selected"]),
          ),
          ...(follows === "Selected"
            ? roster.map((n, i) =>
                person(
                  n,
                  i,
                  toggle(
                    "Follow " + n,
                    false,
                    "follow" + n,
                    get(n + " active", "on") === "off",
                  ),
                  get(n + " active", "on") === "off"
                    ? "Inactive · No alerts"
                    : "",
                ),
              )
            : []),
          row(
            "Saved in preview",
            saved +
              " · " +
              (recipients.length
                ? recipients.length + " active"
                : "No active recipients"),
            <button
              className="sp-action"
              disabled={summary === saved}
              onClick={() => {
                save(summary);
                tell("Recap preferences updated in this preview.");
              }}
            >
              Save
            </button>,
          ),
        );
      case "teams":
        return section(
          "Team directory",
          <form
            key="team"
            className="sp-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                !newTeam.trim() ||
                teams.some(
                  (t) => t.toLowerCase() === newTeam.trim().toLowerCase(),
                )
              )
                return;
              setTeams([...teams, newTeam.trim()]);
              typeTeam("");
            }}
          >
            <input
              aria-label="New team"
              placeholder="New team name"
              value={newTeam}
              onChange={(e) => typeTeam(e.target.value)}
            />
            <button
              className="sp-action"
              disabled={
                !newTeam.trim() ||
                teams.some(
                  (t) => t.toLowerCase() === newTeam.trim().toLowerCase(),
                )
              }
            >
              <Plus /> Add team
            </button>
          </form>,
          ...teams.map((t, i) =>
            row(
              t,
              "Team lead",
              select(
                t + " lead",
                ["Unassigned", ...roster],
                roster[i] && i < 3 ? roster[i] : "Unassigned",
              ),
              <Users />,
            ),
          ),
        );
      case "connections":
        return section(
          "Evidence providers",
          ...["GitHub", "Worktivity", "GoHighLevel", "Nifty"].map((n, i) =>
            row(
              n,
              i === 2 ? "Not connected" : "Connected",
              info(
                "Details",
                n,
                i === 2
                  ? "No account linked. Configure this provider in the web console."
                  : "Sample connection · Read only\nManage account mappings in Evidence. Credentials stay in the web console.",
              ),
            ),
          ),
        );
      case "blueprints":
        return section(
          "Starter templates",
          row(
            "Client Onboarding",
            "5 phases · 9 tasks · Read only",
            info(
              "View blueprint",
              "Client Onboarding",
              "5 phases · 9 tasks\n\nGenerate these tasks from web admin settings or an Otto import. Desktop editing is unavailable.",
            ),
          ),
        );
    }
  }
  const activeGroup = groups(page);
  function links(items: SettingsNavPage<Page>[], full = false) {
    return items.map((p) => (
      <button
        key={p.id}
        className="sp-link"
        ref={!full && p.id === id ? selectedLink : undefined}
        aria-current={p.id === id ? "page" : undefined}
        onClick={() => go(p.id)}
      >
        <p.icon />
        <span>
          {p.label}
          {full && <small>{p.description}</small>}
        </span>
        {full ? <ChevronRight /> : p.id === id ? <i /> : null}
      </button>
    ));
  }
  const brand = (
    <div className="sp-brand">
      <img src={mark} alt="Wrazy" />
      Settings
    </div>
  );
  const finder = (
    <button className="sp-find" onClick={find}>
      <Search /> Find a setting <kbd>Ctrl K</kbd>
    </button>
  );
  const account = (
    <div className="sp-person">
      <b>{initials}</b>
      <span>
        {name}
        <small>{admin ? "Administrator" : "Employee"}</small>
      </span>
    </div>
  );
  const scopes = (
    <div
      className="sp-scopes sp-pills"
      role="group"
      aria-label="Settings scope"
    >
      <button
        aria-pressed={!workspace(page)}
        onClick={() => go(destinations.current.personal)}
      >
        Personal
      </button>
      <button
        aria-pressed={workspace(page)}
        onClick={() => go(destinations.current.workspace)}
      >
        Workspace
      </button>
    </div>
  );
  const controls = (
    <div className="sp-top">
      <button className="sp-mobile" aria-label="Browse settings" onClick={find}>
        <Menu /> Settings
      </button>
      {design === "Tabs" && brand}
      <div className="sp-pills" role="group" aria-label="Design">
        {designs.map((d) => (
          <button
            key={d}
            aria-pressed={design === d}
            onClick={() => setDesign(d)}
          >
            {d}
          </button>
        ))}
      </div>
      <div className="sp-pills" role="group" aria-label="Preview role">
        {["Employee", "Admin"].map((r, i) => (
          <button
            key={r}
            aria-pressed={admin === Boolean(i)}
            onClick={() => role(!!i)}
          >
            {r}
          </button>
        ))}
      </div>
      <button
        className="sp-light"
        aria-label="Toggle theme"
        onClick={() => put("Theme", dark ? "Light" : "Dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
    </div>
  );
  return (
    <div
      className={"sp sp-" + design}
      data-dark={dark}
      data-large={get("Text size") === "Medium"}
      data-workspace={workspace(page)}
    >
      {design !== "Tabs" && (
        <aside>
          {brand}
          {finder}
          {admin && scopes}
          <nav aria-label="Settings pages">
            {[...new Set(scoped.map(groups))].map((g) => (
              <div key={g}>
                <h3>{g}</h3>
                {links(scoped.filter((p) => groups(p) === g))}
              </div>
            ))}
          </nav>
          {account}
        </aside>
      )}
      <div className="sp-pane" ref={pane}>
        <div className="sp-bound">
          {controls}
          {admin && design !== "Tabs" && (
            <div className="sp-narrow">{scopes}</div>
          )}
          {design === "Tabs" && (
            <nav className="sp-bands" aria-label="Settings pages">
              <div className="sp-folders">
                {sections.map((g, i) => (
                  <button
                    key={g}
                    data-ink={i % 4}
                    aria-pressed={activeGroup === g}
                    onClick={() => {
                      if (activeGroup !== g)
                        go(pages.find((p) => groups(p) === g)!.id);
                    }}
                  >
                    {g}
                  </button>
                ))}
                {finder}
              </div>
              <div className="sp-index">
                {links(pages.filter((p) => groups(p) === activeGroup))}
              </div>
            </nav>
          )}
          <main>
            <header className="sp-header">
              <div>
                <div className="sp-kicker">
                  {workspace(page) ? <ShieldCheck /> : <SlidersHorizontal />}
                  {workspace(page)
                    ? "Workspace settings"
                    : [
                          "general",
                          "appearance",
                          "voice",
                          "guides",
                          "about",
                        ].includes(page.id)
                      ? "This device"
                      : "Personal settings"}
                </div>
                <h1 ref={heading} tabIndex={-1}>
                  {page.label}
                </h1>
                <p>{page.description}</p>
              </div>
              <Emblem page={page} number={pages.indexOf(page)} />
            </header>
            <div className="sp-content">{content()}</div>
          </main>
          <footer>
            <span>Interactive preview · Changes reset on reload</span>
            <button onClick={find}>
              All settings <Command size={14} />
            </button>
          </footer>
        </div>
      </div>
      <dialog
        ref={menu}
        aria-label="Find a setting"
        onClose={() => query("")}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.target instanceof HTMLInputElement &&
            results.length
          ) {
            e.preventDefault();
            go(results[0].id);
          }
        }}
      >
        <div className="sp-search">
          <Search />
          <input
            type="search"
            aria-label="Search settings"
            placeholder="Search settings…"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <button
            aria-label="Close search"
            onClick={() => menu.current?.close()}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Search results">
          {results.length ? (
            admin && !term ? (
              <>
                <h3>Personal</h3>
                {links(
                  results.filter((p) => !workspace(p)),
                  true,
                )}
                <h3>Workspace</h3>
                {links(results.filter(workspace), true)}
              </>
            ) : (
              links(results, true)
            )
          ) : (
            <div className="sp-empty">
              No settings found.{" "}
              <button onClick={() => query("")}>Clear search</button>
            </div>
          )}
        </nav>
      </dialog>
      <dialog
        ref={dialog}
        aria-labelledby="sp-title"
        onClose={() => open(null)}
      >
        <div className="sp-info">
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
          <h2 id="sp-title">{modal?.title}</h2>
          <p>{modal?.body}</p>
          <button className="sp-action" onClick={() => dialog.current?.close()}>
            Done
          </button>
        </div>
      </dialog>
      {notice && (
        <div className="sp-toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
