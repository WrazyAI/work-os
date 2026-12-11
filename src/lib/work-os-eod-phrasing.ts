/* Past-tense phrasing for completed work.
 *
 * Task titles are written as instructions ("Redeploy the web app"), but a
 * Completed section is a record of what already happened. This module turns a
 * recognized leading action verb into its simple past form and leaves every
 * other title alone. The verb list is deliberately conservative: a title that
 * starts with a noun, a project name, or an acronym is never rewritten on a
 * guess. Suggestions remain editable, so an unusual phrasing is not a trap.
 */

const IRREGULAR: Record<string, string> = {
  become: "became",
  begin: "began",
  bring: "brought",
  build: "built",
  buy: "bought",
  catch: "caught",
  choose: "chose",
  come: "came",
  cut: "cut",
  do: "did",
  draw: "drew",
  drive: "drove",
  fall: "fell",
  feel: "felt",
  find: "found",
  get: "got",
  give: "gave",
  go: "went",
  grow: "grew",
  hold: "held",
  keep: "kept",
  lead: "led",
  leave: "left",
  make: "made",
  meet: "met",
  pay: "paid",
  put: "put",
  read: "read",
  rebuild: "rebuilt",
  reset: "reset",
  run: "ran",
  see: "saw",
  send: "sent",
  set: "set",
  shut: "shut",
  sit: "sat",
  speak: "spoke",
  spend: "spent",
  split: "split",
  stand: "stood",
  take: "took",
  teach: "taught",
  tell: "told",
  think: "thought",
  understand: "understood",
  win: "won",
  write: "wrote",
};

/* Regular verbs that double their final consonant before -ed. Kept explicit
 * because syllable counting is unreliable, and a wrong double is more visible
 * than leaving a title untouched. */
const DOUBLES = new Set([
  "chat",
  "commit",
  "control",
  "debug",
  "drop",
  "format",
  "log",
  "map",
  "plan",
  "refer",
  "scan",
  "ship",
  "stop",
  "submit",
  "tag",
  "transfer",
]);

const REGULAR = [
  "add", "adjust", "align", "analyze", "answer", "archive", "assemble",
  "audit", "automate", "backfill", "brainstorm", "calculate", "calibrate",
  "call", "capture", "change", "check", "clean", "close", "collect",
  "compare", "complete", "configure", "confirm", "connect", "consolidate",
  "contact", "convert", "coordinate", "create", "debug", "define", "deliver",
  "demo", "deploy", "design", "develop", "document", "draft", "edit", "email",
  "enable", "ensure", "establish", "evaluate", "execute", "expand", "explain",
  "explore", "finalize", "finish", "fix", "follow", "gather", "generate",
  "hand", "handle", "help", "identify", "implement", "improve", "inspect",
  "install", "integrate", "investigate", "land", "launch", "list", "maintain",
  "manage", "measure", "merge", "migrate", "monitor", "move", "note",
  "onboard", "open", "optimize", "organize", "outline", "package", "patch",
  "plan", "polish", "prepare", "present", "produce", "prototype", "prune",
  "publish", "reconcile", "record", "redeploy", "reduce", "refactor", "refine",
  "release", "remove", "rename", "reorganize", "replace", "report", "research",
  "resolve", "respond", "restore", "restructure", "review", "revise", "roll",
  "scale", "scan", "schedule", "scope", "sign", "simplify", "sketch", "source",
  "stage", "start", "streamline", "strengthen", "structure", "summarize",
  "support", "sync", "test", "track", "train", "transfer", "try", "tune", "unblock",
  "unify", "update", "upgrade", "upload", "validate", "verify", "wire",
];

const BASE_VERBS = new Set([...REGULAR, ...DOUBLES, ...Object.keys(IRREGULAR)]);
const PAST_FORMS = new Set(Object.values(IRREGULAR));

/* A task title can start with a word that is also a verb but is really a noun
 * modifier: "Design review" is not an instruction to design a review. These
 * compounds stay as written; the list is deliberately small and common. */
const NOUN_COMPOUND = /^(?:design|test|demo|release|support|build|research|launch)\s+(?:review|plan|prep|notes?|tickets?|triage|pipeline|suite|migration)\b/i;

function pastOf(base: string): string {
  const irregular = IRREGULAR[base];
  if (irregular) return irregular;
  if (DOUBLES.has(base)) return `${base}${base.at(-1)}ed`;
  if (base.endsWith("e")) return `${base}d`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  return `${base}ed`;
}

function preservesCase(original: string, converted: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return converted.toUpperCase();
  if (/^[A-Z]/.test(original)) return `${converted.charAt(0).toUpperCase()}${converted.slice(1)}`;
  return converted;
}

function isAlreadyPast(word: string): boolean {
  const lower = word.toLowerCase();
  if (PAST_FORMS.has(lower)) return true;
  // Every known verb is a base form, so an unknown -ed token is already past.
  return lower.endsWith("ed") && !BASE_VERBS.has(lower);
}

/** Converts a leading action verb (or a verb after a short project prefix) to
 * the simple past. Returns the title unchanged when no safe conversion exists. */
export function toCompletedOutcome(title: string): string {
  const value = String(title ?? "").trim();
  if (!value) return "";
  if (NOUN_COMPOUND.test(value)) return value;

  const prefixed = /^([A-Za-z0-9][^:\n]{0,40}):(\s+)([A-Za-z][A-Za-z0-9'-]*)(.*)$/.exec(value);
  if (prefixed) {
    const [, prefix, gap, first, rest] = prefixed;
    const prefixWord = /^([A-Za-z][A-Za-z0-9'-]*)/.exec(prefix)?.[1]?.toLowerCase() ?? "";
    // When the text before the colon is itself the instruction ("Update docs:
    // API section"), the leading-verb branch below owns the conversion.
    if (!BASE_VERBS.has(prefixWord)) {
      if (NOUN_COMPOUND.test(`${first}${rest}`)) return value;
      const base = first.toLowerCase();
      if (!isAlreadyPast(first) && BASE_VERBS.has(base)) {
        return `${prefix}:${gap}${preservesCase(first, pastOf(base))}${rest}`;
      }
      return value;
    }
  }

  const leading = /^([A-Za-z][A-Za-z0-9'-]*)(.*)$/.exec(value);
  if (!leading) return value;
  const [, first, rest] = leading;
  const base = first.toLowerCase();
  if (isAlreadyPast(first) || !BASE_VERBS.has(base)) return value;
  return `${preservesCase(first, pastOf(base))}${rest}`;
}
