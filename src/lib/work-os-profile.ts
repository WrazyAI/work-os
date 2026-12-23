import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStorageBackend } from "@/lib/db/storage";
import { getEmployeeOnboarding, saveEmployeeAccountSettings } from "@/lib/work-os-onboarding";
import { WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import { chooseOwnPicture, forgetPickedPhoto } from "@/lib/work-os-portraits";
import { profileAvatarObjectPath, profileAvatarUrl, PROFILE_AVATAR_BUCKET } from "@/lib/work-os-profile-photo";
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

export { profileAvatarObjectPath, profileAvatarUrl, PROFILE_AVATAR_BUCKET };

export type WorkOsProfileUpdate = {
  displayName?: unknown;
  removeAvatar?: boolean;
  avatarBytes?: Uint8Array;
  avatarContentType?: string;
  /** What Work OS shows for the employee: "portrait", "photo" or "initials". */
  picture?: unknown;
  settings?: Json;
};

function db() {
  return createAdminClient();
}

function isMissingAvatarError(message: string) {
  return /does not exist|not found/i.test(message);
}

async function readAvatar(userId: string) {
  const result = await getStorageBackend().download(PROFILE_AVATAR_BUCKET, profileAvatarObjectPath(userId));
  if (!result.error) return new Uint8Array(result.data!.arrayBuffer);
  if (isMissingAvatarError(result.error.message)) return null;
  throw new Error(`load profile avatar: ${result.error.message}`);
}

async function restoreAvatar(userId: string, previous: Uint8Array | null) {
  const storage = getStorageBackend();
  if (previous) {
    const result = await storage.upload(PROFILE_AVATAR_BUCKET, profileAvatarObjectPath(userId), Buffer.from(previous), {
      contentType: "image/webp",
      upsert: true,
    });
    if (result.error) throw new Error(result.error.message);
    return;
  }
  const result = await storage.remove(PROFILE_AVATAR_BUCKET, [profileAvatarObjectPath(userId)]);
  if (result.error && !isMissingAvatarError(result.error.message)) throw new Error(result.error.message);
}

async function storeAvatar(userId: string, bytes: Uint8Array, contentType: string) {
  validateAvatarUpload(contentType, bytes.byteLength);
  const normalized = await sharp(Buffer.from(bytes))
    .rotate()
    .resize({ width: 512, height: 512, fit: "cover", withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
  const objectPath = profileAvatarObjectPath(userId);
  const result = await getStorageBackend().upload(PROFILE_AVATAR_BUCKET, objectPath, normalized, {
    contentType: "image/webp",
    upsert: true,
  });
  if (result.error) throw new Error(`save profile avatar: ${result.error.message}`);
  return objectPath;
}

async function removeAvatar(userId: string) {
  const result = await getStorageBackend().remove(PROFILE_AVATAR_BUCKET, [profileAvatarObjectPath(userId)]);
  if (result.error) throw new Error(`remove profile avatar: ${result.error.message}`);
}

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

  if (hasSettings) await saveEmployeeAccountSettings(access, settings);

  const profileUpdate: Json = {};
  if (hasDisplayName) profileUpdate.display_name = validateProfileDisplayName(input.displayName);
  let previousAvatar: Uint8Array | null = null;
  let avatarChanged = false;
  if (hasAvatar) {
    previousAvatar = await readAvatar(access.ctx.user.id);
    await storeAvatar(access.ctx.user.id, input.avatarBytes!, input.avatarContentType ?? "");
    profileUpdate.avatar_url = profileAvatarUrl();
    avatarChanged = true;
  } else if (shouldRemoveAvatar) {
    previousAvatar = await readAvatar(access.ctx.user.id);
    await removeAvatar(access.ctx.user.id);
    profileUpdate.avatar_url = null;
    avatarChanged = true;
  }

  if (Object.keys(profileUpdate).length) {
    const { error } = await db().from("profiles").update({ ...profileUpdate, updated_at: new Date().toISOString() }).eq("id", access.ctx.user.id);
    if (error) {
      if (avatarChanged) {
        try {
          await restoreAvatar(access.ctx.user.id, previousAvatar);
        } catch (rollbackError) {
          const detail = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
          throw new Error(`save profile: ${error.message}; avatar rollback failed: ${detail}`);
        }
      }
      throw new Error(`save profile: ${error.message}`);
    }
  }

  if (shouldRemoveAvatar) await forgetPickedPhoto(access.ctx.user.id);
  if (picture !== undefined) await chooseOwnPicture(access, picture);

  return getEmployeeOnboarding(access);
}
