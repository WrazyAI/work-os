import { Fragment } from "react";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/gi;

/** Punctuation that ends the sentence is not part of the address, but a bracket
 * the address opened itself is. */
function trimAddress(address: string) {
  let url = address;
  for (;;) {
    const last = url.at(-1) ?? "";
    const open = { ")": "(", "]": "[", "}": "{" }[last];
    const stray = open ? url.split(last).length > url.split(open).length : ".,;:!?".includes(last);
    if (!last || !stray) return url;
    url = url.slice(0, -1);
  }
}

/** Filed text with its web addresses made clickable. The words are never
 * changed, and only http(s) addresses become links. */
export function LinkedText({ text }: { text: string }) {
  return <>{text.split(URL_PATTERN).map((piece, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{piece}</Fragment>;
    const url = trimAddress(piece);
    return <Fragment key={index}><a href={url} target="_blank" rel="noreferrer">{url}</a>{piece.slice(url.length)}</Fragment>;
  })}</>;
}
