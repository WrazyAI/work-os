/** Where an account's uploaded profile photo lives, and the address its owner
 * reads it from. */
export const PROFILE_AVATAR_BUCKET = "avatars";
export const PROFILE_AVATAR_PATH = "/api/work-os/me/profile/avatar";

export function profileAvatarObjectPath(userId: string) {
  if (!userId || userId.includes("/") || userId.includes("\\") || userId.includes("..")) {
    throw new Error("invalid profile avatar owner");
  }
  return `${userId}/avatar.webp`;
}

export function profileAvatarUrl(version: string | number = Date.now()) {
  return `${PROFILE_AVATAR_PATH}?v=${encodeURIComponent(String(version))}`;
}
