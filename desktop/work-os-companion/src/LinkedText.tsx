import { Fragment } from "react";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/gi;

/** Filed text with its web addresses made clickable. The words are never
 * changed, and only http(s) addresses become links. */
export function LinkedText({ text }: { text: string }) {
  return <>{text.split(URL_PATTERN).map((piece, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{piece}</Fragment>;
    // Punctuation that ends the sentence is not part of the address.
    const url = piece.replace(/[.,;:!?)\]}]+$/, "");
    return <Fragment key={index}><a href={url} target="_blank" rel="noreferrer">{url}</a>{piece.slice(url.length)}</Fragment>;
  })}</>;
}
