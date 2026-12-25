/** Where an account's uploaded profile photos live, and the address its owner
 * reads the current one from. */
export const PROFILE_AVATAR_BUCKET = "avatars";
export const PROFILE_AVATAR_PATH = "/api/work-os/me/profile/avatar";

const UPLOAD_VERSION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Every upload is its own file, never overwritten, so one version always means
 * the same picture. Photos from before that have a date as their version and
 * share one file. */
export function profileAvatarObjectPath(userId: string, version: string) {
  if (!userId || userId.includes("/") || userId.includes("\\") || userId.includes("..")) {
    throw new Error("invalid profile avatar owner");
  }
  return UPLOAD_VERSION.test(version) ? `${userId}/avatar-${version}.webp` : `${userId}/avatar.webp`;
}

export function profileAvatarUrl(version: string) {
  return `${PROFILE_AVATAR_PATH}?v=${encodeURIComponent(version)}`;
}

/** The version a saved address names, or null when it is not a photo uploaded
 * on the profile page. */
export function profileAvatarVersion(url: string | null | undefined): string | null {
  if (!url?.startsWith(`${PROFILE_AVATAR_PATH}?`)) return null;
  return new URLSearchParams(url.slice(PROFILE_AVATAR_PATH.length + 1)).get("v") || "1";
}

const SITE_AVATAR = /^\/api\/objects\/avatars\/([^/?]+)\/(avatar(?:-([0-9a-f-]{36}))?\.(?:png|jpe?g|gif|webp))(?:\?(.*))?$/;

export type UploadedPhoto = { version: string; objectPath: string };

/** The photo an account uploaded, from the profile page or from the main site's
 * own profile form, which dates its address and used to reuse one file.
 * Any other address is not a photo this person added. */
export function uploadedPhoto(userId: string, url: string | null | undefined): UploadedPhoto | null {
  const version = profileAvatarVersion(url);
  if (version) return { version, objectPath: profileAvatarObjectPath(userId, version) };
  const [, owner, file, upload, query] = url?.match(SITE_AVATAR) ?? [];
  if (!file || owner !== userId) return null;
  return { version: `site-${upload ?? (new URLSearchParams(query).get("t") || "1")}`, objectPath: `${userId}/${file}` };
}

/** The same rule in SQL, for a row of `profiles`. */
export const uploadedPhotoSql = (profile: string) =>
  `(${profile}.avatar_url like '${PROFILE_AVATAR_PATH}?%' or ${profile}.avatar_url ~ ('^/api/objects/avatars/' || ${profile}.id || '/avatar(-[0-9a-f-]{36})?\\.(png|jpe?g|gif|webp)([?]|$)'))`;
