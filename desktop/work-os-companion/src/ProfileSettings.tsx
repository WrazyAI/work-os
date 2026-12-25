import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Camera, Check, Pencil, Trash2, UserRound } from "lucide-react";
import { portraitSubjectKey, type PictureChoice } from "@wrazy/work-os-shared/portrait";
import { PictureBadge, PortraitBadge, useOwnPhotoAllowed, usePicture, usePortraitDirectory } from "@wrazy/work-os-shared/ui/Portrait";
import { WorkArrangementFields } from "@wrazy/work-os-shared/ui/WorkArrangementFields";
import { apiRequestBlob } from "./api";
import { ItemPillGroup, ProviderAccountPills } from "./ProfilePills";
import "./profile-picture.css";
import { SettingsSwitch } from "./SettingsSwitch";
import { TimeField } from "./TimeField";
import type { OnboardingData, OnboardingSchedule, WorkProfileItem } from "./types";
import { supportedTimezones, timezoneLabel } from "@wrazy/work-os-shared/timezones";

const PortraitStudio = lazy(() => import("./admin/PortraitStudio").then((module) => ({ default: module.PortraitStudio })));

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PICTURE_LABELS: Record<PictureChoice, readonly [string, string]> = {
  portrait: ["Portrait", "Your illustration"],
  photo: ["Photo", "Your upload"],
  initials: ["Initials", "From your name"],
};
const LANGUAGE_OPTIONS = [
  ["en", "English"],
  ["fr", "French"],
  ["es", "Spanish"],
  ["de", "German"],
] as const;

export type ProfileFormState = {
  displayName: string;
  timezone: string;
  language: string;
  weekStart: number;
  timeFormat: string;
  schedule: OnboardingSchedule;
  desktopEnabled: boolean;
  sensitiveAppExclusions: string;
  archetypeId: string;
  customRoleTitle: string;
  specialtyIds: string[];
  /** Picked signals and your own additions, kept as one structured list so the
   * save never re-parses typed text and ids stay stable across edits. */
  items: WorkProfileItem[];
  voiceUpdatesEnabled: boolean;
};

/** Form equality is structural because every edit creates a new field object;
 * the profile payload is small enough that a key-sorted snapshot is cheaper
 * and less error-prone than a hand-maintained comparator. Sorting also keeps
 * a control that rebuilds an equivalent object from reading as an edit. */
function profileFormSnapshot(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(profileFormSnapshot);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((snapshot, key) => {
      snapshot[key] = profileFormSnapshot((value as Record<string, unknown>)[key]);
      return snapshot;
    }, {});
  }
  return value;
}

export function profileFormIsDirty(
  form: ProfileFormState,
  baseline: ProfileFormState,
  hasPendingAvatar = false,
  removeAvatar = false,
  pictureChanged = false,
) {
  return hasPendingAvatar || removeAvatar || pictureChanged || JSON.stringify(profileFormSnapshot(form)) !== JSON.stringify(profileFormSnapshot(baseline));
}

export type ProfileSettingsPatch = {
  displayName: string;
  timezone: string;
  language: string;
  weekStart: number;
  timeFormat: string | null;
  schedule: OnboardingSchedule;
  notifications: { desktopEnabled: boolean };
  privacy: { sensitiveAppExclusions: string[] };
  workPreferences: {
    archetypeId: string;
    customRoleTitle: string;
    specialtyIds: string[];
    items: WorkProfileItem[];
    voiceUpdatesEnabled: boolean;
  };
  revision: number;
  clientMutationKey: string;
  source: "desktop";
};

type ProfileSettingsProps = {
  data: OnboardingData;
  mode: "page" | "modal";
  busy?: boolean;
  /** `picture` is sent only when the person changed which one Work OS shows. */
  onSave: (patch: ProfileSettingsPatch, avatar: File | null, removeAvatar: boolean, picture?: PictureChoice) => Promise<void>;
  onNotify: (tone: "success" | "error" | "info", message: string, title?: string) => void;
  /** Page mode reports its dirty state so the shell can guard navigation. */
  onDirtyChange?: (dirty: boolean) => void;
  /** A monotonically increasing token: each blocked navigation opens the
   * save-first dialog once, without reusing a function as React state. */
  leaveRequestToken?: number;
  onLeaveResolved?: (decision: "stay" | "discard" | "saved") => void;
};

const initials = (value: string | null | undefined) => (value ?? "Work OS").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "WO";
const splitList = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 30);

export function profileFormFromData(data: OnboardingData): ProfileFormState {
  const work = data.profile.workPreferences;
  return {
    displayName: data.profile.displayName,
    timezone: data.profile.timezone,
    language: data.profile.language,
    weekStart: data.profile.weekStart,
    timeFormat: data.profile.timeFormat ?? "",
    schedule: {
      arrangement: data.profile.schedule.arrangement,
      daysOfWeek: [...data.profile.schedule.daysOfWeek],
      shiftStart: data.profile.schedule.shiftStart,
      shiftEnd: data.profile.schedule.shiftEnd,
      breaks: data.profile.schedule.breaks.map((item) => ({ ...item })),
    },
    desktopEnabled: data.profile.notifications.desktopEnabled,
    sensitiveAppExclusions: data.profile.privacy.sensitiveAppExclusions.join(", "),
    archetypeId: work.archetypeId ?? work.inferredArchetypeId ?? "",
    customRoleTitle: work.customRoleTitle,
    specialtyIds: [...work.specialtyIds],
    items: work.items.map((item) => ({ ...item })),
    voiceUpdatesEnabled: work.voiceUpdatesEnabled,
  };
}

export function useProfileAvatar(avatarUrl: string | null | undefined) {
  const [source, setSource] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setSource(null);
    if (!avatarUrl) return () => undefined;
    void apiRequestBlob(avatarUrl, "Profile avatar").then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setSource(objectUrl);
    }).catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [avatarUrl]);
  return source;
}

/** The signed-in account's own circle: what the person chose to show, or by
 * default their portrait, then their uploaded photo, then initials. */
export function ProfileAvatar({ name, avatarUrl, className = "" }: { name: string; avatarUrl?: string | null; className?: string }) {
  const picture = usePicture({ self: true });
  const photoAllowed = useOwnPhotoAllowed();
  const source = useProfileAvatar(picture || !photoAllowed ? null : avatarUrl);
  return <span className={`profile-avatar ${picture ? "has-portrait " : ""}${className}`} aria-hidden="true">
    {picture ? <PictureBadge value={picture} /> : source ? <img src={source} alt="" /> : <>{initials(name) || <UserRound size={16} />}</>}
  </span>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="profile-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

const PROFILE_SECTIONS = [
  { id: "identity", label: "Identity" },
  { id: "region", label: "Region & time" },
  { id: "workday", label: "Workday" },
  { id: "privacy", label: "Privacy" },
  { id: "work", label: "Work profile" },
] as const;
type ProfileSectionId = typeof PROFILE_SECTIONS[number]["id"];

/** One section at a time on the page. Every section stays mounted in the one
 * form, so moving between them never touches the draft. */
function ProfileSectionTabs({ active, onSelect }: { active: ProfileSectionId; onSelect: (id: ProfileSectionId) => void }) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = PROFILE_SECTIONS.findIndex((section) => section.id === active);
    const last = PROFILE_SECTIONS.length - 1;
    const next = event.key === "Home" ? 0
      : event.key === "End" ? last
        : event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
          : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1) : null;
    if (next === null) return;
    event.preventDefault();
    const target = PROFILE_SECTIONS[next]!.id;
    onSelect(target);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#profile-tab-${target}`)?.focus();
  };
  return <div className="profile-tabs" role="tablist" aria-label="Profile sections">
    {PROFILE_SECTIONS.map((section) => <button
      key={section.id}
      type="button"
      role="tab"
      id={`profile-tab-${section.id}`}
      aria-controls={`profile-panel-${section.id}`}
      aria-selected={section.id === active}
      tabIndex={section.id === active ? 0 : -1}
      onClick={() => onSelect(section.id)}
      onKeyDown={onKeyDown}
    >{section.label}</button>)}
  </div>;
}

function Section({ id, active, title, description, children }: { id: ProfileSectionId; active: ProfileSectionId | null; title: string; description?: string; children: React.ReactNode }) {
  const panel = active === null ? {} : { id: `profile-panel-${id}`, role: "tabpanel", "aria-labelledby": `profile-tab-${id}`, hidden: active !== id };
  return (
    <section className="profile-editor-section" {...panel}>
      <header>
        <h3>{title}</h3>
        {description ? <p>{description}</p> : null}
      </header>
      <div className="profile-section-content">{children}</div>
    </section>
  );
}

/** The navigation fence for the inline profile page. It is deliberately a
 * native dialog so the modal layer, focus trap, and Escape handling come from
 * the platform; Keep editing is focused first so Enter can never discard. */
function UnsavedProfileChangesDialog({ saving, busy, error, onKeepEditing, onDiscard, onSave }: {
  saving: boolean;
  busy: boolean;
  error: string | null;
  onKeepEditing: () => void;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
      keepRef.current?.focus({ preventScroll: true });
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return <dialog
    ref={dialogRef}
    className="profile-leave-dialog"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby={titleId}
    aria-describedby={descriptionId}
    onCancel={(event) => { event.preventDefault(); if (!saving) onKeepEditing(); }}
  >
    <div className="profile-leave-panel">
      <span className="profile-leave-eyebrow">Unsaved changes</span>
      <h2 id={titleId}>Save your profile changes?</h2>
      <p id={descriptionId}>You changed your profile. Save before leaving this page, or discard the changes.</p>
      {error ? <p className="profile-leave-error" role="alert">{error}</p> : null}
      <div className="profile-leave-actions">
        <button ref={keepRef} type="button" className="profile-leave-keep" disabled={saving} onClick={onKeepEditing}>Keep editing</button>
        <button type="button" className="profile-leave-discard" disabled={saving} onClick={onDiscard}>Discard changes</button>
        <button type="button" className="primary" disabled={saving || busy} onClick={onSave}>{saving ? "Saving…" : "Save changes"}</button>
      </div>
    </div>
  </dialog>;
}

export function ProfileSettings({ data, mode, busy = false, onSave, onNotify, onDirtyChange, leaveRequestToken = 0, onLeaveResolved }: ProfileSettingsProps) {
  const initialForm = useMemo(
    () => profileFormFromData(data),
    [data.draft.revision, data.profile.displayName, data.profile.avatarUrl],
  );
  const [form, setForm] = useState(initialForm);
  const [baseline, setBaseline] = useState(initialForm);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  /** An unsaved choice of what to show; null keeps the saved one. */
  const [picture, setPicture] = useState<PictureChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [section, setSection] = useState<ProfileSectionId>("identity");
  const pictureName = useId();
  /** The person's own portrait editor, in place of the form. Everything typed in
   * the form stays in this component meanwhile. */
  const [drawing, setDrawing] = useState(false);
  const drawButtonRef = useRef<HTMLButtonElement | null>(null);
  const formElementRef = useRef<HTMLFormElement | null>(null);
  const leaveTokenRef = useRef(0);
  const saveButtonRef = useRef<HTMLButtonElement | null>(null);
  const dirtyChangeRef = useRef(onDirtyChange);
  dirtyChangeRef.current = onDirtyChange;
  /* The form values most recently sent to the server. A response may arrive
   * after the person edits another field; comparing against this snapshot
   * lets the saved baseline rebase without replacing that newer draft. */
  const lastSubmittedRef = useRef(initialForm);
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;
  const savePendingRef = useRef(false);
  const submittedAvatarRef = useRef<File | null>(null);
  const submittedRemoveAvatarRef = useRef(false);
  const formRef = useRef(form);
  formRef.current = form;
  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;
  const removeAvatarRef = useRef(removeAvatar);
  removeAvatarRef.current = removeAvatar;
  const submittedPictureRef = useRef<PictureChoice | null>(null);
  const pictureRef = useRef(picture);
  pictureRef.current = picture;
  const avatarSource = useProfileAvatar(removeAvatar ? null : data.profile.avatarUrl);
  const previewSource = avatarPreview ?? avatarSource;
  const directory = usePortraitDirectory();
  const portrait = directory?.self ?? null;
  const savedPicture = directory?.selfPicture ?? "portrait";
  const hasPhoto = avatar !== null || (!removeAvatar && !!data.profile.avatarUrl);
  /* Until the person chooses, their portrait shows, then their photo, then
     initials. A choice counts only while the picture behind it exists. */
  const options = ([portrait && "portrait", hasPhoto && "photo", "initials"] as const).filter((option) => !!option) as PictureChoice[];
  const savedShown = savedPicture !== "portrait" && options.includes(savedPicture) ? savedPicture : options[0]!;
  const shown = picture && options.includes(picture) ? picture : savedShown;
  const pictureChanged = shown !== savedShown;
  const canPick = options.length > 1 && directory?.available === true;
  const timezones = useMemo(() => supportedTimezones(), []);
  const selectedArchetype = data.catalog.archetypes.find((entry) => entry.id === form.archetypeId) ?? null;
  const dirty = profileFormIsDirty(form, baseline, avatar !== null, removeAvatar, pictureChanged);

  useEffect(() => {
    // A save response can land after another field changed. Preserve that
    // newer draft and rebase its baseline instead of replacing it with the
    // server's acknowledgement. An external refresh must also never clobber a
    // local draft or a failed save; only a clean form accepts the new data.
    const localDraft = profileFormIsDirty(
      formRef.current,
      baselineRef.current,
      avatarRef.current !== null,
      removeAvatarRef.current,
      pictureRef.current !== null,
    );
    const changedAfterSubmit = profileFormIsDirty(formRef.current, lastSubmittedRef.current)
      || avatarRef.current !== submittedAvatarRef.current
      || removeAvatarRef.current !== submittedRemoveAvatarRef.current
      || pictureRef.current !== submittedPictureRef.current;
    if (localDraft && (!savePendingRef.current || changedAfterSubmit)) {
      setBaseline(initialForm);
      return;
    }
    setForm(initialForm);
    setBaseline(initialForm);
    setAvatar(null);
    setRemoveAvatar(false);
    setPicture(null);
    setSaved(false);
    setSaveError(null);
    lastSubmittedRef.current = initialForm;
    submittedAvatarRef.current = null;
    submittedRemoveAvatarRef.current = false;
    submittedPictureRef.current = null;
  }, [initialForm]);

  useEffect(() => {
    if (mode !== "page") return;
    dirtyChangeRef.current?.(dirty);
  }, [dirty, mode]);

  useEffect(() => {
    if (mode !== "page") return;
    return () => dirtyChangeRef.current?.(false);
  }, [mode]);

  useEffect(() => {
    if (mode !== "page" || !leaveRequestToken || leaveRequestToken === leaveTokenRef.current) return;
    leaveTokenRef.current = leaveRequestToken;
    setDrawing(false);
    setSaveError(null);
    setLeaveOpen(true);
  }, [leaveRequestToken, mode]);

  useEffect(() => {
    if (!avatar) {
      setAvatarPreview(null);
      return;
    }
    const source = URL.createObjectURL(avatar);
    setAvatarPreview(source);
    return () => URL.revokeObjectURL(source);
  }, [avatar]);

  function patchForm(patch: Partial<ProfileFormState>) {
    setForm((current) => ({ ...current, ...patch }));
    setSaved(false);
    setSaveError(null);
  }

  function updateSchedule(patch: Partial<OnboardingSchedule>) {
    setForm((current) => ({ ...current, schedule: { ...current.schedule, ...patch } }));
    setSaved(false);
    setSaveError(null);
  }

  function selectArchetype(archetypeId: string) {
    const archetype = data.catalog.archetypes.find((entry) => entry.id === archetypeId);
    patchForm({ archetypeId, specialtyIds: [], ...(archetype?.id === "custom" ? {} : { customRoleTitle: "" }) });
  }

  function selectAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    if (!AVATAR_TYPES.has(file.type)) {
      onNotify("error", "Choose a JPEG, PNG, or WebP image.", "Photo not changed");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      onNotify("error", "Photos must be 5MB or smaller.", "Photo not changed");
      return;
    }
    setAvatar(file);
    setRemoveAvatar(false);
    // Someone adding a photo most likely wants to see it. The choice appears
    // right beside it, unsaved, so anything else is one click away.
    setPicture("photo");
    setSaved(false);
    setSaveError(null);
  }

  function discardForm(notify = true) {
    savePendingRef.current = false;
    setForm(baseline);
    setAvatar(null);
    setAvatarPreview(null);
    setRemoveAvatar(false);
    setPicture(null);
    setSaved(false);
    setSaveError(null);
    lastSubmittedRef.current = baseline;
    submittedAvatarRef.current = null;
    submittedRemoveAvatarRef.current = false;
    submittedPictureRef.current = null;
    if (notify) onNotify("info", "Your unsaved profile changes were discarded.", "Changes discarded");
  }

  /** A blocked save opens the section that needs the fix, on the field itself. */
  function revealSection(id: ProfileSectionId, field: string | HTMLElement) {
    if (mode !== "page") return;
    setSection(id);
    window.setTimeout(() => {
      if (document.querySelector("dialog[open]")) return;
      (typeof field === "string" ? formElementRef.current?.querySelector<HTMLElement>(field) : field)?.focus();
    }, 0);
  }

  /** The page form opts out of the browser's own check: it cannot point at a
   * field in a hidden section, so a half-typed time would block Save silently. */
  function invalidField(): { field: HTMLInputElement; section: ProfileSectionId } | null {
    const fields = Array.from(formElementRef.current?.querySelectorAll<HTMLInputElement>('[id^="profile-panel-"] :is(input, select, textarea)') ?? []);
    const field = fields.find((entry) => entry.willValidate && !entry.validity.valid);
    const owner = field?.closest('[id^="profile-panel-"]')?.id.replace("profile-panel-", "");
    const target = PROFILE_SECTIONS.find((entry) => entry.id === owner);
    return field && target ? { field, section: target.id } : null;
  }

  async function saveProfile(): Promise<boolean> {
    const invalid = invalidField();
    if (invalid) {
      const label = invalid.field.getAttribute("aria-label") ?? invalid.field.labels?.[0]?.textContent?.trim();
      const message = label ? `Finish or correct “${label}” before saving.` : "Finish or correct the highlighted field before saving.";
      revealSection(invalid.section, invalid.field);
      setSaveError(message);
      onNotify("error", message, "Settings not saved");
      return false;
    }
    if (!form.displayName.trim()) {
      const message = "Add a display name before saving.";
      revealSection("identity", 'input[autocomplete="name"]');
      setSaveError(message);
      onNotify("error", message, "Profile not saved");
      return false;
    }
    if (!form.schedule.daysOfWeek.length) {
      const message = "Choose at least one scheduled day.";
      revealSection("workday", ".work-arrangement-day input");
      setSaveError(message);
      onNotify("error", message, "Settings not saved");
      return false;
    }
    // Capture the submitted values so an edit made while the request is in
    // flight stays dirty instead of being mistaken for part of the save.
    const submittedForm = form;
    lastSubmittedRef.current = submittedForm;
    submittedAvatarRef.current = avatar;
    submittedRemoveAvatarRef.current = removeAvatar;
    submittedPictureRef.current = picture;
    savePendingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({
        displayName: submittedForm.displayName.trim(),
        timezone: submittedForm.timezone,
        language: submittedForm.language.trim() || "en",
        weekStart: submittedForm.weekStart,
        timeFormat: submittedForm.timeFormat || null,
        schedule: submittedForm.schedule,
        notifications: { desktopEnabled: submittedForm.desktopEnabled },
        privacy: { sensitiveAppExclusions: splitList(submittedForm.sensitiveAppExclusions) },
        // github_username is seeded during onboarding and then managed with the
        // workspace's provider mappings, so this modal omits it from the patch
        // and the stored value stays untouched.
        workPreferences: {
          archetypeId: submittedForm.archetypeId,
          customRoleTitle: submittedForm.customRoleTitle.trim(),
          specialtyIds: submittedForm.specialtyIds,
          items: submittedForm.items,
          voiceUpdatesEnabled: submittedForm.voiceUpdatesEnabled,
        },
        revision: data.draft.revision,
        clientMutationKey: crypto.randomUUID(),
        source: "desktop",
      }, avatar, removeAvatar, ...(pictureChanged ? [shown] : []));
      setBaseline(submittedForm);
      setAvatar(null);
      setAvatarPreview(null);
      setRemoveAvatar(false);
      setPicture(null);
      submittedAvatarRef.current = null;
      submittedRemoveAvatarRef.current = false;
      submittedPictureRef.current = null;
      setSaved(true);
      setSaveError(null);
      onNotify("success", "Your profile and workspace preferences are synced.", "Settings saved");
      return true;
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Your settings could not be saved.";
      setSaveError(message);
      onNotify("error", message, "Settings not saved");
      return false;
    } finally {
      savePendingRef.current = false;
      setSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveProfile();
  }

  function keepEditing() {
    setLeaveOpen(false);
    onLeaveResolved?.("stay");
    // The native dialog restores the nav button that opened this fence; move
    // focus to the save bar so the next action is the one that resolves it.
    window.setTimeout(() => saveButtonRef.current?.focus({ preventScroll: true }), 0);
  }

  function discardAndLeave() {
    discardForm();
    setLeaveOpen(false);
    onLeaveResolved?.("discard");
  }

  async function saveAndLeave() {
    if (await saveProfile()) {
      setLeaveOpen(false);
      onLeaveResolved?.("saved");
    }
  }

  function closeDrawing() {
    setDrawing(false);
    window.setTimeout(() => drawButtonRef.current?.focus({ preventScroll: true }), 0);
  }

  const visibleSection = mode === "page" ? section : null;
  const photoImage = previewSource ? <img src={previewSource} alt="" /> : null;
  const face = (option: PictureChoice) => option === "portrait" && portrait ? <PortraitBadge value={portrait} />
    : option === "photo" && photoImage ? photoImage : initials(form.displayName);
  const content = <>
    <Section id="identity" active={visibleSection} title="Identity" description="The details Work OS uses across your workspace.">
      <div className="profile-identity">
        <div className="profile-photo-stack">
          <span className={`profile-photo-preview${shown === "portrait" ? " has-portrait" : ""}`}>{face(shown)}</span>
          <div className="profile-photo-actions">
            <label className="profile-photo-button">
              <Camera size={14} /> {hasPhoto ? "Change photo" : "Upload photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || saving} onChange={selectAvatar} />
            </label>
            {hasPhoto && <button type="button" className="profile-remove-photo" disabled={busy || saving} onClick={() => { setAvatar(null); setPicture(null); setRemoveAvatar(true); setSaved(false); setSaveError(null); }}><Trash2 size={13} /> Remove photo</button>}
            {directory?.available && directory.selfSubject && <button type="button" ref={drawButtonRef} className="profile-photo-button" disabled={busy || saving} onClick={() => setDrawing(true)}><Pencil size={13} /> {portrait ? "Edit portrait" : "Design portrait"}</button>}
          </div>
          {canPick ? <fieldset className="profile-picture-pick" disabled={busy || saving}>
            <legend>Show in Work OS</legend>
            {options.map((value) => (
              <label key={value}>
                <input type="radio" name={pictureName} value={value} checked={shown === value} onChange={() => { setPicture(value); setSaved(false); setSaveError(null); }} />
                <span className="profile-picture-face" aria-hidden="true">{face(value)}</span>
                <span><b>{PICTURE_LABELS[value][0]}</b><small>{PICTURE_LABELS[value][1]}</small></span>
              </label>
            ))}
            <p>Coworkers see the one you pick.</p>
          </fieldset> : !hasPhoto ? <p className="profile-picture-note">{directory?.available
            ? "Your initials show until you upload a photo or design a portrait. Coworkers see what you add."
            : "Your initials show until you upload a photo."}</p> : null}
        </div>
        <div className="profile-identity-fields">
          <Field label="Display name" hint="Shown across Work OS."><input value={form.displayName} maxLength={120} onChange={(event) => patchForm({ displayName: event.target.value })} autoComplete="name" /></Field>
          <Field label="Account email" hint="Managed by your sign-in provider."><input value={data.profile.email} readOnly aria-readonly="true" /></Field>
        </div>
      </div>
    </Section>

    <Section id="region" active={visibleSection} title="Region &amp; time" description="Set local time, language, and calendar defaults.">
      <div className="profile-field-grid">
        <Field label="Timezone"><select value={form.timezone} onChange={(event) => patchForm({ timezone: event.target.value })}>{timezones.map((timezone) => <option key={timezone} value={timezone}>{timezoneLabel(timezone)}</option>)}</select></Field>
        <Field label="Language"><select value={form.language} onChange={(event) => patchForm({ language: event.target.value })}>{!LANGUAGE_OPTIONS.some(([value]) => value === form.language) && <option value={form.language}>{form.language}</option>}{LANGUAGE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="Week starts"><select value={String(form.weekStart)} onChange={(event) => patchForm({ weekStart: Number(event.target.value) })}><option value="1">Monday</option><option value="0">Sunday</option><option value="6">Saturday</option></select></Field>
        <Field label="Time format"><select value={form.timeFormat} onChange={(event) => patchForm({ timeFormat: event.target.value })}><option value="">Use workspace default</option><option value="24h">24-hour</option><option value="12h">12-hour</option></select></Field>
      </div>
    </Section>

    <Section id="workday" active={visibleSection} title="Workday" description="Choose your work arrangement and expected workdays.">
      <div className="profile-schedule">
        <div className="profile-schedule-note">Flexible arrangements and changes to them are proposals for administrator review.</div>
        <WorkArrangementFields value={form.schedule} onChange={(next) => updateSchedule(next)} disabled={busy || saving} authoritativeBreaks={data.breakPolicy.worktivityAuthoritative} TimeInput={TimeField} />
      </div>
      <div className="profile-preference-row"><div><strong>Desktop check-ins</strong><small>Show scheduled check-ins from the desktop companion. Snooze one from Otto when it’s due.</small></div><SettingsSwitch label="Desktop check-ins" checked={form.desktopEnabled} onChange={(value) => patchForm({ desktopEnabled: value })} /></div>
    </Section>

    <Section id="privacy" active={visibleSection} title="Privacy" description="Keep sensitive apps and domains outside activity context.">
      <Field label="Sensitive app or domain exclusions" hint="Separate entries with commas."><input value={form.sensitiveAppExclusions} onChange={(event) => patchForm({ sensitiveAppExclusions: event.target.value })} placeholder="password manager, private.example" /></Field>
      <div className="profile-readonly-row"><div><strong>Screenshot analysis consent</strong><small>Managed through the onboarding safety step.</small></div><span className={`status-chip${data.profile.privacy.screenshotAnalysisConsent ? " is-positive" : ""}`}>{data.profile.privacy.screenshotAnalysisConsent ? "Accepted" : "Not accepted"}</span></div>
    </Section>

    <Section id="work" active={visibleSection} title="Work profile" description="Give Otto enough context to understand the work you do.">
      <div className="profile-field-grid"><Field label="Work scope"><select value={form.archetypeId} onChange={(event) => selectArchetype(event.target.value)}>{data.catalog.archetypes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></Field><Field label="Custom role title"><input value={form.customRoleTitle} onChange={(event) => patchForm({ customRoleTitle: event.target.value })} placeholder={selectedArchetype?.id === "custom" ? "e.g. Customer operations" : "Optional"} /></Field></div>
      {selectedArchetype?.specialties.length ? <fieldset className="profile-specialties"><legend>Specialties</legend><div>{selectedArchetype.specialties.map((specialty) => <label key={specialty.id}><input type="checkbox" checked={form.specialtyIds.includes(specialty.id)} onChange={() => patchForm({ specialtyIds: form.specialtyIds.includes(specialty.id) ? form.specialtyIds.filter((id) => id !== specialty.id) : [...form.specialtyIds, specialty.id] })} /><span>{specialty.name}</span></label>)}</div></fieldset> : null}
      <div className="profile-field-grid">
        <ItemPillGroup kind="responsibility" legend="Responsibilities" legendId="profile-responsibilities-legend" items={form.items} options={selectedArchetype?.items ?? []} disabled={busy || saving} onChange={(items) => patchForm({ items })} />
        <ItemPillGroup kind="deliverable" legend="Outputs" legendId="profile-outputs-legend" items={form.items} options={selectedArchetype?.items ?? []} disabled={busy || saving} onChange={(items) => patchForm({ items })} />
      </div>
      <ItemPillGroup kind="evidence" legend="Evidence sources" legendId="profile-evidence-legend" items={form.items} options={selectedArchetype?.items ?? []} disabled={busy || saving} onChange={(items) => patchForm({ items })} />
      {data.providerAccounts ? <ProviderAccountPills accounts={data.providerAccounts} /> : null}
      <div className="profile-preference-row"><div><strong>Voice updates</strong><small>Use voice notes as drafts for work updates.</small></div><SettingsSwitch label="Voice updates" checked={form.voiceUpdatesEnabled} onChange={(value) => patchForm({ voiceUpdatesEnabled: value })} /></div>
    </Section>
  </>;

  const actions = <div className={`profile-editor-actions${mode === "page" ? " is-page" : ""}`}>
    <span className={`profile-save-state${saveError && !saving ? " is-error" : ""}`} role="status">{saving ? "Saving…" : saveError ? saveError : dirty ? "You have unsaved changes." : saved ? <><Check size={14} /> Saved to your account</> : "Changes sync when you save."}</span>
    {mode === "page" ? <button type="button" className="profile-discard" disabled={busy || saving} onClick={() => discardForm()}>Discard</button> : null}
    <button ref={saveButtonRef} type="submit" className="primary" disabled={busy || saving}>{saving ? "Saving…" : "Save changes"}</button>
  </div>;
  const showActions = mode === "modal" || dirty || saving;
  const leaveDialog = mode === "page" && leaveOpen ? <UnsavedProfileChangesDialog
    saving={saving}
    busy={busy}
    error={saveError}
    onKeepEditing={keepEditing}
    onDiscard={discardAndLeave}
    onSave={() => void saveAndLeave()}
  /> : null;

  if (drawing && directory?.selfSubject) {
    const key = portraitSubjectKey(directory.selfSubject);
    const name = form.displayName.trim() || data.profile.email;
    const studio = <Suspense fallback={<p className="profile-picture-note" role="status">Loading portrait editor…</p>}>
      <PortraitStudio solo members={[{ key, subject: directory.selfSubject, name, detail: "Your portrait", search: "" }]} initialKey={key} onClose={closeDrawing} />
    </Suspense>;
    return mode === "modal" ? <div className="profile-editor profile-editor-modal"><div className="task-modal-body profile-editor-body">{studio}</div></div> : studio;
  }

  return mode === "modal"
    ? <form className="profile-editor profile-editor-modal" onSubmit={submit}><div className="task-modal-body profile-editor-body">{content}</div>{actions}</form>
    : <form ref={formElementRef} noValidate className="profile-editor profile-editor-page" onSubmit={submit}><ProfileSectionTabs active={section} onSelect={setSection} />{content}{showActions ? actions : null}{leaveDialog}</form>;
}
