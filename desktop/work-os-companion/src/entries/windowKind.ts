/** The floating companion is opened as `index.html?window=avatar` (tauri.conf,
 * dev fixtures, film scripts). Everything else is the main window. */
export function isAvatarWindow(search: string): boolean {
  return new URLSearchParams(search).get("window") === "avatar";
}
