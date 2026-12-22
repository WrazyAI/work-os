/** A person's initials in one of four printed inks, so dense Settings lists
 * scan by shape as well as name. Decorative: the name is always beside it. */
export function PersonInk({ name }: { name: string }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = words.slice(0, 2).map((word) => Array.from(word)[0]!.toUpperCase()).join("") || "?";
  const ink = Array.from(name).reduce((total, letter) => total + letter.codePointAt(0)!, 0) % 4;
  return <span className="person-ink" data-ink={ink} aria-hidden="true">{initials}</span>;
}
