import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getPool } from "@/lib/db/pool";
import { getStorageBackend } from "@/lib/db/storage";
import { execSql, queryOne, queryRequired, withTransaction } from "@/lib/db/typed";
import { getEmployeeOnboarding, prepareEmployeeAccountSettings } from "@/lib/work-os-onboarding";
import { WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import { chooseOwnPicture, forgetPickedPhoto } from "@/lib/work-os-portraits";
import { profileAvatarObjectPath, profileAvatarUrl, profileAvatarVersion, PROFILE_AVATAR_BUCKET, uploadedPhoto, type UploadedPhoto } from "@/lib/work-os-profile-photo";
import { isPictureChoice } from "@wrazy/work-os-shared/portrait";

type Json = Record<string, unknown>;

export const PROFILE_AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const PROFILE_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateProfileDisplayName(value: unknown) {
  const displayName = typeof value === "string" ? value.trim() : "";
  if (!displayName) throw new Error("display name is required");
  if (displayName.length > 120) throw new Error("display name must be 120 characters or fewer");
  return displayName;
}

export function validateAvatarUpload(contentType: unknown, size: number) {
  if (typeof contentType !== "string" || !PROFILE_AVATAR_TYPES.has(contentType.toLowerCase())) {
    throw new Error("avatar must be a JPEG, PNG, or WebP image");
  }
  if (!Number.isInteger(size) || size <= 0) throw new Error("avatar must not be empty");
  if (size > PROFILE_AVATAR_MAX_BYTES) throw new Error("avatar must be 5MB or smaller");
}

export { profileAvatarObjectPath, profileAvatarUrl, profileAvatarVersion, PROFILE_AVATAR_BUCKET };

export type WorkOsProfileUpdate = {
  displayName?: unknown;
  removeAvatar?: boolean;
  avatarBytes?: Uint8Array;
  avatarContentType?: string;
  /** What Work OS shows for the employee: "portrait", "photo" or "initials". */
  picture?: unknown;
  settings?: Json;
};

/** The photo the account shows now, as its owner reads it. */
export async function readProfileAvatar(userId: string): Promise<ArrayBuffer | null> {
  const row = await queryOne<{ avatar_url: string | null }>(getPool(), "select avatar_url from profiles where id = $1", [userId]);
  const version = profileAvatarVersion(row?.avatar_url);
  return version ? readAvatar(profileAvatarObjectPath(userId, version)) : null;
}

async function readAvatar(objectPath: string): Promise<ArrayBuffer | null> {
  const { data, error } = await getStorageBackend().download(PROFILE_AVATAR_BUCKET, objectPath);
  if (!error) return data!.arrayBuffer;
  if (/does not exist|not found/i.test(error.message)) return null;
  throw new Error(`load profile avatar: ${error.message}`);
}

/** Stores an upload beside the current photo, which stays as it is, and returns
 * its version. */
async function storeAvatar(userId: string, bytes: Uint8Array, contentType: string): Promise<string> {
  validateAvatarUpload(contentType, bytes.byteLength);
  const normalized = await sharp(Buffer.from(bytes))
    .rotate()
    .resize({ width: 512, height: 512, fit: "cover", withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
  const version = randomUUID();
  const result = await getStorageBackend().upload(PROFILE_AVATAR_BUCKET, profileAvatarObjectPath(userId, version), normalized, {
    contentType: "image/webp",
  });
  if (result.error) throw new Error(`save profile avatar: ${result.error.message}`);
  return version;
}

async function deleteAvatar(objectPath: string) {
  const result = await getStorageBackend().remove(PROFILE_AVATAR_BUCKET, [objectPath]);
  if (result.error) throw new Error(`remove profile avatar: ${result.error.message}`);
}

/** Runs `settle` with the photo the profile shows, holding the profile so no
 * save, removal or unconfirmed commit can change that photo meanwhile. */
const withShownPhoto = (userId: string, settle: (shown: UploadedPhoto | null) => Promise<void>) => withTransaction(async (tx) => {
  const row = await queryRequired<{ avatar_url: string | null }>(tx, "select avatar_url from profiles where id = $1 for update", [userId]);
  await settle(uploadedPhoto(userId, row.avatar_url));
});

/** Deletes a photo's file unless the profile still shows it. The save is already
 * settled, so a leftover file is logged and never changes its outcome. */
export async function discardPhoto(userId: string, photo: UploadedPhoto | null) {
  if (!photo) return;
  try {
    await withShownPhoto(userId, async (shown) => {
      if (shown?.objectPath !== photo.objectPath) await deleteAvatar(photo.objectPath);
    });
  } catch (error) {
    console.warn("[work-os-profile] unused photo not deleted", error instanceof Error ? error.message : error);
  }
}

/** Puts a deleted photo back while the profile still shows it. Older main-site
 * uploads share one file, so the version tells a newer photo from this one. */
async function restorePhoto(userId: string, { version, objectPath }: UploadedPhoto, bytes: ArrayBuffer) {
  try {
    await withShownPhoto(userId, async (shown) => {
      if (shown?.objectPath !== objectPath || shown.version !== version) return;
      const result = await getStorageBackend().upload(PROFILE_AVATAR_BUCKET, objectPath, Buffer.from(bytes), {
        contentType: `image/${objectPath.split(".").pop()!.replace("jpg", "jpeg")}`,
      });
      if (result.error) throw new Error(result.error.message);
    });
  } catch (error) {
    console.error("[work-os-profile] photo not restored after a failed save", error instanceof Error ? error.message : error);
  }
}

/** Saves settings, name, photo and picture choice together, or none of them. */
export async function updateWorkOsProfile(access: WorkOsAccess, input: WorkOsProfileUpdate) {
  const hasDisplayName = input.displayName !== undefined;
  const hasAvatar = input.avatarBytes !== undefined;
  const shouldRemoveAvatar = input.removeAvatar === true;
  const settings = input.settings ?? {};
  const hasSettings = Object.keys(settings).some((key) => !["displayName", "avatar", "removeAvatar", "picture"].includes(key));
  if (!hasDisplayName && !hasAvatar && !shouldRemoveAvatar && !hasSettings && input.picture === undefined) {
    throw new Error("at least one profile setting is required");
  }
  if (hasAvatar && shouldRemoveAvatar) throw new Error("choose an avatar or remove the current avatar, not both");
  const { picture } = input;
  if (picture !== undefined && !isPictureChoice(picture)) throw new WorkOsValidationError("Choose the portrait, the photo, or initials.");
  if (picture === "photo" && shouldRemoveAvatar) throw new WorkOsValidationError("Choose the photo or remove it, not both.");

  const userId = access.ctx.user.id;
  const displayName = hasDisplayName ? validateProfileDisplayName(input.displayName) : null;
  const saveSettings = hasSettings ? await prepareEmployeeAccountSettings(access, settings) : null;
  const uploaded = hasAvatar ? await storeAvatar(userId, input.avatarBytes!, input.avatarContentType ?? "") : null;
  const avatarChanged = uploaded !== null || shouldRemoveAvatar;

  let replaced: UploadedPhoto | null = null;
  let deleted: ArrayBuffer | null = null;
  try {
    await withTransaction(async (tx) => {
      await saveSettings?.(tx);
      if (hasDisplayName || avatarChanged) {
        const current = await queryRequired<{ avatar_url: string | null }>(
          tx, "select avatar_url from profiles where id = $1 for update", [userId], "save profile: this account has no profile",
        );
        if (avatarChanged) replaced = uploadedPhoto(userId, current.avatar_url);
        await execSql(tx, `
          update profiles
             set display_name = coalesce($2, display_name),
                 avatar_url = case when $3 then $4 else avatar_url end,
                 updated_at = now()
           where id = $1
        `, [userId, displayName, avatarChanged, uploaded && profileAvatarUrl(uploaded)]);
      }
      if (shouldRemoveAvatar) await forgetPickedPhoto(userId, tx);
      if (picture !== undefined) await chooseOwnPicture(access, picture, tx);
      // Last, so a photo is reported as removed only once its file is gone.
      if (shouldRemoveAvatar && replaced) {
        deleted = await readAvatar(replaced.objectPath);
        await deleteAvatar(replaced.objectPath);
      }
    });
  } catch (error) {
    if (uploaded) await discardPhoto(userId, uploadedPhoto(userId, profileAvatarUrl(uploaded)));
    if (deleted && replaced) await restorePhoto(userId, replaced, deleted);
    throw error;
  }
  if (uploaded) await discardPhoto(userId, replaced);

  return getEmployeeOnboarding(access);
}
