import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  normalizePersonPhotos, normalizePortraitDirectory, normalizePortraitRecord, photoRetryDelay, portraitSubjectKey, samePortrait, withOwnPicture, withSavedPortrait,
  type PersonPhotos, type PictureChoice, type PortraitConfig, type PortraitDirectory, type PortraitRecord, type PortraitSaveRequest,
  type PortraitSaveResponse, type PortraitSubject,
} from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import { ApiRequestError, apiRequest } from "./api";

/** Portraits belong to one account in one workspace. Both are part of the
 * cache key, so a switch starts empty instead of showing the last person. */
export type PortraitScope = { organizationId: string; userId: string };

export const portraitKeys = {
  all: () => ["work-os", "portraits"] as const,
  directory: (scope: PortraitScope) => ["work-os", "portraits", scope.organizationId, scope.userId] as const,
  photos: (scope: PortraitScope, versions: string) => ["work-os", "portrait-photos", scope.organizationId, scope.userId, versions] as const,
};
const PORTRAIT_STALE_MS = 5 * 60_000;

export type PortraitTransport = {
  load: (scope: PortraitScope) => Promise<unknown>;
  /** Small copies of the photos people show. */
  photos: (scope: PortraitScope) => Promise<unknown>;
  save: (scope: PortraitScope, request: PortraitSaveRequest) => Promise<PortraitSaveResponse>;
};

export const apiPortraitTransport: PortraitTransport = {
  load: (scope) => apiRequest<unknown>("/api/work-os/portraits", {}, scope),
  photos: async (scope) => (await apiRequest<{ photos?: unknown }>("/api/work-os/portraits/photos", {}, scope)).photos,
  save: (scope, { subject, expectedRevision, config }) => apiRequest<PortraitSaveResponse>("/api/work-os/portraits", {
    method: "PUT",
    body: JSON.stringify({ ...subject, expectedRevision, config }),
  }, scope),
};

/** After the profile page saved the account's own picture, so every avatar
 * changes with it instead of at the next read. */
export async function ownPictureSaved(client: QueryClient, scope: PortraitScope, { picture, photoRemoved }: {
  picture?: PictureChoice; photoRemoved: boolean;
}) {
  const queryKey = portraitKeys.directory(scope);
  await client.cancelQueries({ queryKey });
  client.setQueryData<PortraitDirectory>(queryKey, (value) => {
    if (!value) return value;
    // Removing the photo ends a choice that showed it, and leaves initials be.
    const next = picture ?? (photoRemoved && value.selfPicture === "photo" ? "portrait" : null);
    return next ? withOwnPicture(value, next) : value;
  });
  void client.invalidateQueries({ queryKey });
}

/* --- Editing ------------------------------------------------------------- */

/** One person's unsaved work. It lives above the pages, so changing person,
 * section, or workspace view never discards it, and a slow save still lands
 * after the editor is closed. */
export type PortraitEdit = {
  config: PortraitConfig | null;
  /** The saved revision this draft replaces. */
  revision: number;
  saving?: boolean;
  problem?: { kind: "conflict" | "failed"; message: string };
};
type Edits = Record<string, PortraitEdit>;

export type PortraitEditor = {
  status: "loading" | "error" | "unavailable" | "ready";
  retry: () => void;
  saved: (subject: PortraitSubject) => PortraitRecord;
  edit: (subject: PortraitSubject) => PortraitEdit | null;
  change: (subject: PortraitSubject, config: PortraitConfig | null) => void;
  revert: (subject: PortraitSubject) => void;
  /** "saved" only when the server confirmed it. "left" when the account or
   * workspace changed meanwhile, so nothing here should mention the outcome. */
  save: (subject: PortraitSubject) => Promise<"saved" | "failed" | "left">;
};

const NONE: PortraitRecord = { config: null, revision: 0 };
const NO_EDITS: Edits = {};
const without = (edits: Edits, id: string): Edits =>
  Object.fromEntries(Object.entries(edits).filter(([key]) => key !== id));
const Editor = createContext<PortraitEditor | null>(null);
export const usePortraitEditor = () => useContext(Editor);

const recordFor = (directory: PortraitDirectory | null, subject: PortraitSubject): PortraitRecord =>
  ("personId" in subject ? directory?.people[subject.personId] : directory?.members[subject.membershipId]) ?? NONE;

const conflictRecord = (error: unknown) => error instanceof ApiRequestError && error.reason === "portrait_changed"
  ? normalizePortraitRecord((error.payload as { current?: unknown } | null)?.current)
  : null;

function failureReason(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return "Try again.";
  if (error.status === null) return "Work OS could not be reached. Check your connection, then try again.";
  if (error.status === 403) return "Your account can no longer edit portraits in this workspace.";
  return error.message;
}

/** Loads one directory for every avatar in the app and owns unsaved edits. */
export function WorkOsPortraits({ scope, transport = apiPortraitTransport, children }: {
  /** Null while signed out, or until the session names the current workspace. */
  scope: PortraitScope | null;
  transport?: PortraitTransport;
  children: ReactNode;
}) {
  const client = useQueryClient();
  const organizationId = scope?.organizationId ?? "";
  const userId = scope?.userId ?? "";
  const scopeKey = scope ? `${organizationId}:${userId}` : null;
  const key = portraitKeys.directory({ organizationId, userId });
  const query = useQuery<PortraitDirectory>({
    queryKey: key,
    enabled: scopeKey !== null,
    staleTime: PORTRAIT_STALE_MS,
    queryFn: async () => {
      const directory = normalizePortraitDirectory(await transport.load({ organizationId, userId }), { organizationId, userId });
      if (!directory) throw new Error("Portraits were returned for a different workspace.");
      return directory;
    },
  });
  const directory = scopeKey !== null && query.data ? query.data : null;

  // The photos people show, in one read. The versions are part of the key, so
  // a new upload is fetched once and an unchanged one never again. One that did
  // not load is asked for again.
  const versions = JSON.stringify(Object.entries(directory?.photos ?? {}).sort(([left], [right]) => left < right ? -1 : 1));
  const photos = useQuery<PersonPhotos>({
    queryKey: portraitKeys.photos({ organizationId, userId }, versions),
    enabled: versions !== "[]",
    staleTime: Infinity,
    refetchInterval: ({ state }) => photoRetryDelay(directory?.photos ?? {}, state.data, state.dataUpdateCount + state.errorUpdateCount),
    // Everyone else's photo stays up while one person's new photo loads.
    placeholderData: (previous, last) => last?.queryKey[2] === organizationId && last.queryKey[3] === userId ? previous : undefined,
    queryFn: async () => normalizePersonPhotos(await transport.photos({ organizationId, userId })),
  });

  // Edits are stored with the scope they were made in and are invisible to any
  // other, so no draft can cross an account or workspace.
  const [store, setStore] = useState<{ scopeKey: string | null; edits: Edits }>({ scopeKey, edits: NO_EDITS });
  const edits = store.scopeKey === scopeKey ? store.edits : NO_EDITS;
  const latest = useRef({ scopeKey, edits, directory });
  useEffect(() => { latest.current = { scopeKey, edits, directory }; });
  /** Counts every arrival in a workspace, including a return to the same one. */
  const entry = useRef(0);
  useEffect(() => {
    entry.current += 1;
    setStore((current) => current.scopeKey === scopeKey ? current : { scopeKey, edits: NO_EDITS });
  }, [scopeKey]);
  const update = useCallback((forScope: string | null, change: (edits: Edits) => Edits) => {
    if (latest.current.scopeKey !== forScope) return;
    setStore((current) => ({ scopeKey: forScope, edits: change(current.scopeKey === forScope ? current.edits : NO_EDITS) }));
  }, []);

  const { refetch } = query;
  const change = useCallback((subject: PortraitSubject, config: PortraitConfig | null) => {
    const id = portraitSubjectKey(subject);
    const saved = recordFor(latest.current.directory, subject);
    update(latest.current.scopeKey, (current) => {
      if (current[id]?.saving) return current;
      if (samePortrait(config, saved.config)) return without(current, id);
      return { ...current, [id]: { config, revision: current[id]?.revision ?? saved.revision } };
    });
  }, [update]);
  const revert = useCallback((subject: PortraitSubject) => {
    const id = portraitSubjectKey(subject);
    update(latest.current.scopeKey, (current) => {
      if (!current[id] || current[id].saving) return current;
      return without(current, id);
    });
  }, [update]);
  const save = useCallback(async (subject: PortraitSubject) => {
    const id = portraitSubjectKey(subject);
    const { scopeKey: savedScope, edits: current } = latest.current;
    const edit = current[id];
    if (!savedScope || !edit || edit.saving) return "failed";
    const startedIn = entry.current;
    const target = { organizationId, userId };
    const directoryKey = portraitKeys.directory(target);
    const patch = (change: (directory: PortraitDirectory) => PortraitDirectory) => client.setQueryData<PortraitDirectory>(
      directoryKey, (value) => value && change(value),
    );
    // Leaving a workspace drops its drafts, and coming back can start a new one
    // for the same person. A draft is locked while saving, so within one entry
    // it is still the one this save began with.
    const settle = (next: (edits: Edits) => Edits) => {
      const owned = entry.current === startedIn;
      if (owned) update(savedScope, next);
      return owned;
    };
    update(savedScope, (all) => ({ ...all, [id]: { config: edit.config, revision: edit.revision, saving: true } }));
    try {
      const result = await transport.save(target, { subject, expectedRevision: edit.revision, config: edit.config });
      const portrait = normalizePortraitRecord(result?.portrait);
      if (!portrait || !samePortrait(portrait.config, edit.config)) throw new Error("The server did not confirm this portrait.");
      // A read already in flight predates this save and must not undo it.
      await client.cancelQueries({ queryKey: directoryKey });
      patch((value) => withSavedPortrait(value, { subject, portrait, own: result.own === true }));
      const owned = settle((all) => without(all, id));
      void client.invalidateQueries({ queryKey: directoryKey });
      return owned ? "saved" : "left";
    } catch (error) {
      const theirs = conflictRecord(error);
      if (theirs) {
        await client.cancelQueries({ queryKey: directoryKey });
        // Whose identity it is does not change here; the refetch settles `self`.
        patch((value) => withSavedPortrait(value, { subject, portrait: theirs, own: false }));
        void client.invalidateQueries({ queryKey: directoryKey });
      }
      const owned = settle((all) => ({
        ...all,
        [id]: {
          config: edit.config,
          revision: theirs?.revision ?? edit.revision,
          problem: theirs
            ? { kind: "conflict", message: "Someone else changed this portrait while you were editing. Your changes are still here. Save again to replace theirs, or revert to use it." }
            : { kind: "failed", message: `Your changes are not saved. ${failureReason(error)}` },
        },
      }));
      return owned ? "failed" : "left";
    }
  }, [client, organizationId, transport, update, userId]);

  const failed = query.isError && !directory;
  const editor = useMemo<PortraitEditor>(() => ({
    status: directory ? (directory.available ? "ready" : "unavailable") : failed ? "error" : "loading",
    retry: () => void refetch(),
    saved: (subject) => recordFor(directory, subject),
    edit: (subject) => edits[portraitSubjectKey(subject)] ?? null,
    change, revert, save,
  }), [change, directory, edits, failed, refetch, revert, save]);

  return (
    <Editor.Provider value={editor}>
      <PortraitProvider directory={directory} photos={photos.data}>{children}</PortraitProvider>
    </Editor.Provider>
  );
}
