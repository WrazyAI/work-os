import { PictureBadge, usePicture, type PortraitIdentity } from "@wrazy/work-os-shared/ui/Portrait";

/** A person's portrait or picked photo, otherwise their initials in one of four
 * printed inks, so dense Settings lists scan by shape as well as name. Pass an
 * id wherever the record has one. Decorative: the name is always beside it. */
export function PersonInk({ name, personId, membershipId }: PortraitIdentity & { name: string }) {
  const picture = usePicture({ personId, membershipId });
  if (picture) return <span className="person-ink has-portrait" aria-hidden="true"><PictureBadge value={picture} /></span>;
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = words.slice(0, 2).map((word) => Array.from(word)[0]!.toUpperCase()).join("") || "?";
  const ink = Array.from(name).reduce((total, letter) => total + letter.codePointAt(0)!, 0) % 4;
  return <span className="person-ink" data-ink={ink} aria-hidden="true">{initials}</span>;
}
