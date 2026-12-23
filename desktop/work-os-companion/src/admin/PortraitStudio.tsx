import { memo, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, RotateCcw, Search, X } from "lucide-react";
import {
  isPortraitPalette, PORTRAIT_FIELDS, PORTRAIT_PALETTES, PORTRAIT_STARTER, portraitChoices, portraitSubjectKey,
  type PortraitConfig, type PortraitField, type PortraitSubject,
} from "@wrazy/work-os-shared/portrait";
import { PortraitArt, PortraitBadge, usePortraitDirectory } from "@wrazy/work-os-shared/ui/Portrait";
import { useNotifications } from "../NotificationFlyouts";
import { usePortraitEditor } from "../portraits";
import { adminRoleLabel } from "./adminNotifications";
import type { OrganizationMembershipRow } from "./types";
import { cx, nameInitials } from "./ui";
import "./portrait-studio.css";

/* --- Members ------------------------------------------------------------- */

export type PortraitMember = { key: string; subject: PortraitSubject; name: string; detail: string; search: string };

export const memberSubject = (member: Pick<OrganizationMembershipRow, "id" | "person_id">): PortraitSubject =>
  member.person_id ? { personId: member.person_id } : { membershipId: member.id };

/** Everyone whose identity can appear in the app: each membership, then the
 * employees on the roster who have no login yet. */
export function portraitMembers(
  memberships: readonly OrganizationMembershipRow[],
  people: ReadonlyArray<Record<string, unknown>>,
): PortraitMember[] {
  const members = memberships.map((member): PortraitMember => {
    const subject = memberSubject(member);
    const email = member.email ?? member.person?.email ?? null;
    const name = member.person?.display_name ?? email ?? "Unmapped member";
    const detail = member.active ? adminRoleLabel(member.role) : `${adminRoleLabel(member.role)} · Inactive`;
    return { key: portraitSubjectKey(subject), subject, name, detail, search: `${name} ${email ?? ""} ${detail}`.toLowerCase() };
  });
  const roster = people.flatMap((person): PortraitMember[] => {
    if (!person.id) return [];
    const subject = { personId: String(person.id) };
    const email = person.email ? String(person.email) : "";
    const name = String(person.display_name ?? (email || "Unnamed person"));
    return [{ key: portraitSubjectKey(subject), subject, name, detail: "No login", search: `${name} ${email} no login`.toLowerCase() }];
  });
  // One employee has one portrait, however many memberships point at them.
  const unique = new Map<string, PortraitMember>();
  for (const member of [...members, ...roster]) if (!unique.has(member.key)) unique.set(member.key, member);
  return [...unique.values()];
}

/* --- Options ------------------------------------------------------------- */

const SECTIONS = {
  Hair: ["hair", "ink", "beard"],
  Face: ["skin", "face", "smile"],
  Accessories: ["glasses", "earrings"],
  Colors: ["shirt", "paper"],
} as const satisfies Record<string, readonly PortraitField[]>;
type Section = keyof typeof SECTIONS;

const FIELD_LABELS: Record<PortraitField, string> = {
  hair: "Hairstyle", ink: "Hair color", beard: "Facial hair", skin: "Skin tone", face: "Face shape",
  smile: "Expression", glasses: "Eyewear", earrings: "Earrings", shirt: "Shirt", paper: "Background",
};
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const Options = memo(function Options({ field, value, disabled, change }: {
  field: PortraitField; value: PortraitConfig; disabled: boolean; change: (next: PortraitConfig) => void;
}) {
  const palette: Record<string, string> | null = isPortraitPalette(field) ? PORTRAIT_PALETTES[field] : null;
  return (
    <fieldset className={`mp-options mp-${field}`} disabled={disabled}>
      <legend>{FIELD_LABELS[field]}{palette ? <span> · {capitalize(value[field])}</span> : null}</legend>
      <div>
        {portraitChoices(field).map((choice) => {
          const sample = { ...value, [field]: choice } as PortraitConfig;
          return (
            <button
              key={choice} type="button" title={palette ? capitalize(choice) : undefined}
              className={palette ? "mp-color" : field === "hair" ? "mp-cut" : "mp-chip"}
              aria-pressed={value[field] === choice} aria-label={capitalize(choice)}
              onClick={() => change(sample)}
            >
              {palette ? <span style={{ background: palette[choice] }} />
                : field === "hair" ? <><PortraitArt value={{ ...sample, glasses: "None", earrings: "None", beard: "None" }} />{choice}</>
                  : choice}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
});

function Face({ name, portrait }: { name: string; portrait: PortraitConfig | null }) {
  return <span className="mp-face" aria-hidden>{portrait ? <PortraitBadge value={portrait} /> : nameInitials(name)}</span>;
}

const Row = memo(function Row({ member, portrait, selected, note, select }: {
  member: PortraitMember; portrait: PortraitConfig | null; selected: boolean; note: string | null; select: (key: string) => void;
}) {
  return (
    <button type="button" data-portrait-row={member.key} aria-pressed={selected} onClick={() => select(member.key)}>
      <Face name={member.name} portrait={portrait} />
      <span className="mp-row-copy"><b>{member.name}</b><small>{note ?? member.detail}</small></span>
      {selected ? <ChevronRight size={16} aria-hidden /> : null}
    </button>
  );
});

/** Brings a row into its own list without scrolling the page or the editor. */
function revealRow(list: HTMLElement | null, key: string) {
  const row = list?.querySelector<HTMLElement>(`[data-portrait-row="${CSS.escape(key)}"]`);
  if (!list || !row) return;
  const target = row.getBoundingClientRect();
  const bounds = list.getBoundingClientRect();
  list.scrollLeft += Math.min(0, target.left - bounds.left) + Math.max(0, target.right - bounds.right);
  list.scrollTop += Math.min(0, target.top - bounds.top) + Math.max(0, target.bottom - bounds.bottom);
}

/* --- Studio -------------------------------------------------------------- */

const LINES = Array.from({ length: 25 }, (_, index) => index * 2 - 31);

/** Settings → Members → Edit portrait, and one person's own editor in Profile
 * settings. The pass shows exactly what every avatar in the app will draw once
 * the portrait is saved. */
export function PortraitStudio({ members, initialKey, solo = false, onClose }: {
  members: readonly PortraitMember[]; initialKey: string;
  /** The signed-in person's own editor: no member list, and no stepping. */
  solo?: boolean;
  onClose: (lastKey: string) => void;
}) {
  const editor = usePortraitEditor();
  const directory = usePortraitDirectory();
  const notifications = useNotifications();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const sections = useRef<HTMLElement>(null);
  const create = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState(initialKey);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<Section>("Hair");
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const shown = useRef<string | null>(null);

  const member = members.find((entry) => entry.key === selected) ?? members[0];
  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(
    () => normalized ? members.filter((entry) => entry.search.includes(normalized)) : members,
    [members, normalized],
  );

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: "nearest" });
    revealRow(list.current, initialKey);
    // Opening is the only time focus moves here; later selections keep theirs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    shown.current = member?.key ?? null;
    return () => { shown.current = null; };
  }, [member?.key]);

  if (!editor || !member) return null;
  const { subject, name } = member;
  const saved = editor.saved(subject);
  const edit = editor.edit(subject);
  const portrait = edit ? edit.config : saved.config;
  const saving = edit?.saving === true;
  const ready = editor.status === "ready";
  const idle = !edit || saving;
  const choice = directory?.choices["personId" in subject ? subject.personId : subject.membershipId];
  const own = !!directory?.selfSubject && portraitSubjectKey(directory.selfSubject) === member.key;
  const position = filtered.findIndex((entry) => entry.key === member.key);

  const select = (key: string) => { setSelected(key); setConfirmed(null); };
  const step = (offset: number) => {
    const next = filtered[position < 0 ? 0 : (position + offset + filtered.length) % filtered.length];
    if (!next) return;
    select(next.key);
    revealRow(list.current, next.key);
  };
  const change = (next: PortraitConfig | null) => { setConfirmed(null); editor.change(subject, next); };
  const begin = () => {
    change(saved.config ?? PORTRAIT_STARTER);
    requestAnimationFrame(() => sections.current?.querySelector("button")?.focus({ preventScroll: true }));
  };
  const clear = () => {
    change(null);
    requestAnimationFrame(() => create.current?.focus({ preventScroll: true }));
  };
  const save = async () => {
    if (idle) return;
    const removed = edit.config === null;
    const outcome = await editor.save(subject);
    if (outcome === "saved") {
      const receipt = own ? (removed ? "Your photo or initials show instead." : "Your portrait now shows across Work OS.")
        : removed ? `${name} now appears with their profile photo or initials.`
          : choice ? `${name}’s portrait is saved. They chose to show their ${choice}.` : `${name}’s portrait now shows across Work OS.`;
      // The editor confirms beside its own buttons. A flyout would cover them,
      // so it is only for a save that lands after the administrator moved on.
      if (shown.current === member.key) setConfirmed(removed ? "Portrait removed" : "Portrait saved");
      else notifications.success(receipt, removed ? "Portrait removed" : "Portrait saved");
    } else if (outcome === "failed" && shown.current !== member.key) {
      notifications.error(`${own ? "Your" : `${name}’s`} changes are still in the portrait editor.`, "Portrait not saved");
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    if (query) setQuery("");
    else onClose(member.key);
  };
  const noteFor = (key: PortraitMember) => {
    const pending = editor.edit(key.subject);
    return !pending ? null : pending.saving ? "Saving…" : pending.problem ? "Not saved" : "Unsaved changes";
  };
  const status = saving ? "Saving…" : edit ? (edit.config ? "Unsaved changes" : "Unsaved: portrait will be removed") : confirmed ?? "";

  return (
    <section className={cx("mp", solo && "is-solo")} aria-labelledby={headingId} onKeyDown={onKeyDown}>
      <div className="mp-heading">
        <button type="button" onClick={() => onClose(member.key)}><ArrowLeft size={17} aria-hidden /> {solo ? "Back to profile" : "Back to members"}</button>
        <h3 id={headingId} ref={heading} tabIndex={-1}>{solo ? "Your portrait" : "Edit portrait"}</h3>
      </div>
      <div className="mp-grid">
        {solo ? null : <aside aria-label="Members">
          <label>
            <Search size={16} aria-hidden />
            <input type="search" aria-label="Find a member" placeholder="Find a member" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="mp-list" ref={list}>
            {filtered.map((entry) => (
              <Row
                key={entry.key} member={entry} portrait={editor.saved(entry.subject).config}
                selected={entry.key === member.key} note={noteFor(entry)} select={select}
              />
            ))}
            {!filtered.length ? <button type="button" className="mp-clear" onClick={() => setQuery("")}>No matches · Clear search <X size={14} aria-hidden /></button> : null}
          </div>
        </aside>}
        <article aria-label={`Portrait for ${name}`} aria-busy={saving || editor.status === "loading"}>
          <div className="mp-cover" style={{ background: portrait ? PORTRAIT_PALETTES.paper[portrait.paper] : PORTRAIT_PALETTES.paper.stone }}>
            <svg className="mp-lines" aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice">
              {LINES.map((angle) => <ellipse key={angle} cx="200" cy="146" rx="266" ry="76" transform={`rotate(${angle} 200 146)`} />)}
            </svg>
            <div className="mp-print" key={member.key}>
              {portrait ? <PortraitArt value={portrait} /> : <Face name={name} portrait={null} />}
            </div>
            <span className="mp-num" aria-hidden>Nº {member.key.slice(member.key.indexOf(":") + 1).slice(-4).toUpperCase()}</span>
            <span className="mp-code" aria-hidden />
          </div>
          <div className="mp-who">
            <Face name={name} portrait={portrait} />
            <div><b title={name}>{name}</b><small>{member.detail}</small></div>
            {solo ? null : ([[-1, "Previous member", ChevronLeft], [1, "Next member", ChevronRight]] as const).map(([offset, label, Icon]) => (
              <button
                key={label} type="button" aria-label={label} title={label}
                disabled={!filtered.length || (filtered.length < 2 && position >= 0)} onClick={() => step(offset)}
              ><Icon size={18} aria-hidden /></button>
            ))}
          </div>

          {editor.status === "loading" ? <p className="mp-notice" role="status">Loading portraits…</p> : null}
          {editor.status === "unavailable" ? <p className="mp-notice" role="status">Portraits need a server update before they can be edited here. Photos and initials still work.</p> : null}
          {editor.status === "error" ? (
            <p className="mp-notice is-problem" role="alert">Portraits could not be loaded, so editing is paused. <button type="button" onClick={editor.retry}>Try again</button></p>
          ) : null}
          {edit?.problem ? <p className="mp-notice is-problem" role="alert">{edit.problem.message}</p> : null}

          {ready && choice ? <p className="mp-notice" role="status">{own
            ? `You chose to show your ${choice}. Saving a portrait shows it instead.`
            : `${name} chose to show their ${choice}. The portrait appears if they switch back in Profile settings.`}</p> : null}

          {ready && portrait ? <>
            <nav aria-label="Portrait options" ref={sections}>
              {(Object.keys(SECTIONS) as Section[]).map((key) => (
                <button key={key} type="button" aria-pressed={key === section} onClick={() => setSection(key)}>{key}</button>
              ))}
            </nav>
            <div className="mp-fields">
              {PORTRAIT_FIELDS.filter((field) => (SECTIONS[section] as readonly PortraitField[]).includes(field)).map((field) => (
                <Options key={field} field={field} value={portrait} disabled={saving} change={change} />
              ))}
            </div>
          </> : null}
          {ready && !portrait ? (
            <div className="mp-empty">
              <b>{edit ? "Portrait will be removed" : "No portrait yet"}</b>
              <p>{own ? (edit ? "Your profile photo or initials will show instead." : "Your profile photo or initials show for now.")
                : `${name} ${edit ? "will appear" : "appears"} with their profile photo or initials.`} {edit ? `${own ? "Your" : "Their"} photo is not changed.` : "Nothing is drawn until you choose it."}</p>
              <button type="button" ref={create} disabled={saving} onClick={begin}>{saved.config ? "Keep portrait" : "Create portrait"}</button>
            </div>
          ) : null}

          {ready ? (
            <footer>
              {portrait ? <button type="button" disabled={saving} onClick={clear}>Remove</button> : null}
              <span className={cx("mp-status", !!confirmed && !edit && "is-saved")} role="status">{status}</span>
              <button type="button" aria-disabled={idle} onClick={() => { if (!idle) { setConfirmed(null); editor.revert(subject); } }}><RotateCcw size={15} aria-hidden /> Revert</button>
              <button type="button" className="mp-save" aria-disabled={idle} onClick={() => void save()}>
                <Check size={17} aria-hidden /> {edit && !edit.config ? "Remove portrait" : "Save portrait"}
              </button>
            </footer>
          ) : null}
        </article>
      </div>
    </section>
  );
}
