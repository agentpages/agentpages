import type { LiveBrought, LiveChange, LiveDocument, LiveVerdict, LiveModel } from "@agentpages/protocol";

/** The letter at each id. One that was removed is empty. */
type Letters = ReadonlyMap<string, string>;

/** The name under which a Store must have `lettersModel` for the cases of live documents. */
export const LETTERS = "letters";

const LINE = /^(?<id>[\w.-]+)=(?<letter>.)?(?:<(?<on>[\w.-]+))?(?:@(?<by>[\w-]+))?$/u;

/** Who wrote a letter, as its id names them. */
const WRITER = /[^_]+(?=_)/u;

interface Line {
  id: string;
  letter: string;
  /** The id of a letter the document must hold, or the same update bring. */
  on: string | undefined;
  /** In whose name it is written, if it says so. */
  by: string | undefined;
}

const linesIn = (bytes: Uint8Array): Line[] =>
  new TextDecoder()
    .decode(bytes)
    .split("\n")
    .flatMap((line) => {
      const { id, letter = "", on, by } = LINE.exec(line)?.groups ?? {};
      return id === undefined ? [] : [{ id, letter, on, by }];
    });

/** Letters as bytes: a line for each, in the order of their ids. */
const bytesOf = (letters: Iterable<[string, string]>): Uint8Array => {
  const lines = Array.from(letters, ([id, letter]) => `${id}=${letter}`);
  lines.sort();
  return new TextEncoder().encode(lines.join("\n"));
};

/** `letters` with more of them. One that was removed stays so. */
const withLines = (letters: Letters, lines: readonly Pick<Line, "id" | "letter">[]): Map<string, string> => {
  const all = new Map(letters);
  lines.forEach(({ id, letter }) => {
    if (all.get(id) !== "") all.set(id, letter);
  });
  return all;
};

const folded = (parts: readonly Uint8Array[]): Letters => withLines(new Map(), parts.flatMap(linesIn));

/** What a document reads as: its letters in the order of their ids. */
const textOf = (letters: Letters): string => linesIn(bytesOf(letters)).map(({ letter }) => letter).join("");

interface Step {
  before: Letters;
  after: Letters;
  notices: string[];
}

const changeOf = ({ before, after, notices }: Step): LiveChange | null => {
  const fresh = [...after].filter(([id, letter]) => before.get(id) !== letter);
  return fresh.length === 0 ? null : { update: bytesOf(fresh), notices };
};

/** Letters after more of them, with every bracket that they open closed. */
const repaired = (before: Letters, lines: readonly Pick<Line, "id" | "letter">[]): Step => {
  const brought = withLines(before, lines);
  const open = [...brought].filter(([id, letter]) => letter === "(" && !brought.has(`${id}.`)).map(([id]) => id);
  const after = withLines(brought, open.map((id) => ({ id: `${id}.`, letter: ")" })));
  return { before, after, notices: open.map((id) => `The bracket at ${id} was closed.`) };
};

const refuse = (error: "InvalidParams" | "Conflict", message: string): LiveVerdict<never> => ({ ok: false, refusal: { error, message } });

const merge = ({ parts }: LiveDocument, { update, by: author }: LiveBrought): LiveVerdict<LiveChange | null> => {
  const lines = linesIn(update);
  const step = repaired(folded(parts), lines);
  if (lines.length === 0) return refuse("InvalidParams", "The update holds no letters.");
  if (lines.some(({ by }) => by !== undefined && by !== author.id)) return refuse("InvalidParams", "The update signs letters as someone else.");
  const missing = lines.find(({ on }) => on !== undefined && !step.after.has(on));
  if (missing !== undefined) return refuse("InvalidParams", `The letter at ${missing.id} builds on one the document does not hold.`);
  return { ok: true, value: changeOf(step) };
};

/** The names before the `_` of ids that the document does not have. */
const writers = ({ parts }: LiveDocument, update: Uint8Array): string[] => {
  const held = folded(parts);
  const named = linesIn(update).flatMap(({ id }) => (held.has(id) ? [] : (WRITER.exec(id) ?? [])));
  return [...new Set(named)];
};

const restore = ({ parts }: LiveDocument, earlier: readonly Uint8Array[]): LiveChange | null => {
  const [before, then] = [folded(parts), folded(earlier)];
  const removed = [...before].filter(([id, letter]) => then.get(id) !== letter).map(([id]) => ({ id, letter: "" }));
  const lost = [...then].filter(([id, letter]) => before.get(id) !== letter);
  const again = lost.map(([id, letter]) => ({ id: `${id}.${before.size}`, letter }));
  return changeOf({ before, after: withLines(before, [...removed, ...again]), notices: [] });
};

/**
 * The model the cases of live documents use. A document is letters, each under an id for good: an update is a line
 * `id=letter` for each, `id=` removes one, and `id=letter<other` builds on the letter at `other`. An id
 * `name_rest` is one that `name` writes, and `id=letter@name` says that `name` is its author. A bracket that is
 * opened is closed at the same id with a dot after it, and `restore` gives what comes back new ids. An agent's edit is
 * a text to add at ids that start with the session, which a text that ends in `!` takes no more of, and the one view
 * is `text`.
 */
export const lettersModel: LiveModel = {
  state: ({ parts }) => bytesOf(folded(parts)),
  writers,
  merge,
  restore,
  edit: ({ session, parts }, { edit }) => {
    const before = folded(parts);
    if (typeof edit !== "string") return refuse("InvalidParams", "An edit is a text.");
    if (textOf(before).endsWith("!")) return refuse("Conflict", "The text takes no more letters.");
    const step = repaired(before, Array.from(edit, (letter, index) => ({ id: `${session}-${before.size + index}`, letter })));
    return { ok: true, value: { change: changeOf(step), answer: textOf(step.after) } };
  },
  read: ({ parts }, view) => (view === "text" ? { ok: true, value: textOf(folded(parts)) } : refuse("InvalidParams", "The only view is text.")),
  anchors: () => ({}),
};
