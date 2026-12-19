import { coversIn } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { typedIn } from "./play.ts";

/** A letter, with no name when nobody in the play typed it, or a block, a row or a cell by its id, and what is said of it: `comment t1`, `ins k3f9a`. */
export interface Said {
  name: string;
  covers: Set<string>;
  /** Of a letter, the block it is in. */
  block?: Node;
  /** Whether it is a cell with nothing in it, as one that a merge made in the place of one that went. */
  isBlank?: boolean;
}

const isComment = (cover: string): boolean => cover.startsWith("comment ");

const coversSaid = (node: Node): Set<string> => new Set(coversIn(node).filter(({ kind }) => kind !== "link").map(({ kind, fields }) => `${kind} ${String(fields.thread ?? fields.s)}`));

const nameOf = (node: Node, parent: Node | null): string => `#${node.type.name === "cell" ? `${String(parent?.attrs.id)}/${String(node.attrs.column)}` : String(node.attrs.id)}`;

/** The letters of a text, or an atom, in a block. */
const wordsSaid = (node: Node, block: Node | null): Said[] => {
  const said = { covers: coversSaid(node), ...(block && { block }) };
  if (!node.isText) return [{ name: typeof node.attrs.note === "string" ? `^${node.attrs.note}` : "", ...said }];
  return Array.from(node.textContent, (letter) => Object.assign({ name: typedIn(letter)[0] ?? "" }, said));
};

/** Everything in a document that was typed, and every block, row and cell that has a comment, in its order, with what is said of it. */
export const saidIn = (doc: Node): Said[] => {
  const all: Said[] = [];
  doc.descendants((...[node, , parent]) => {
    if (node.isInline) all.push(...wordsSaid(node, parent));
    else all.push({ name: nameOf(node, parent), covers: new Set([...coversSaid(node)].filter(isComment)), isBlank: node.type.name === "cell" && node.textContent === "" });
  });
  return all;
};

/** The threads that anything in a document has, those on words that nobody in the play typed too. */
export const threadsIn = (doc: Node): Set<string> => {
  const threads = new Set<string>();
  doc.descendants((node) => {
    for (const { kind, fields } of coversIn(node)) if (kind === "comment") threads.add(String(fields.thread));
  });
  return threads;
};

/** What someone did to a document: how they had it before and after, and what may happen to the spans of what is there. */
export interface Deed {
  by: string;
  before: Said[];
  after: Said[];
  /** A comment began. */
  comments?: boolean;
  /** Suggestions may change: the person suggests or decides. */
  suggestions?: boolean;
  /** The person undid or redid something. */
  back?: boolean;
  /** An earlier version came back, as it was then. */
  earlier?: boolean;
}

/** Whether something is said of a letter or a block, and who changed that. */
interface Entry {
  name: string;
  cover: string;
  isOn: boolean;
  by: Set<string>;
}

/** Something that a deed said of a letter or a block, or took back. */
interface Change extends Pick<Entry, "name" | "cover" | "isOn"> {
  /** Where it is in the document after the deed. */
  at: number;
}

/** What should be said of every letter, from what each did in their own copy, and what went wrong on the way. */
export interface Ledger {
  record: (deed: Deed) => void;
  /** What a document says that it should not, or does not say that it should. What two people changed at once counts only as far as it was ever said. */
  faultsIn: (doc: Node) => string[];
}

const isBlock = (name: string): boolean => name.startsWith("#");

const twiceIn = (all: readonly string[]): string[] => [...new Set(all.filter((one, at) => all.indexOf(one) !== at))];

const namesOf = (all: readonly Said[]): string[] => all.map(({ name }) => name);

/** The letters and blocks that stand twice for a moment, as one that is suggested to go here and to come there. */
const copiesIn = ({ before, after }: Deed): Set<string> => new Set([before, after].flatMap((all) => twiceIn(namesOf(all))));

/** Whether something stands twice, or is a cell of a row that an undo brings back while an earlier version has it too: its blocks stand twice, and the row may end outside its table. */
const isCopied = ({ back }: Deed, [name, copies]: [string, ReadonlySet<string>]): boolean =>
  copies.has(name) || (back === true && name.includes("/") && [...copies].some((copy) => isBlock(copy)));

/** Whether all the letters that went from between two others had a thread, if any went. Letters that nobody typed cannot be told apart. */
const isInPlace = ({ before }: Deed, { cover, beside }: { cover: string; beside: readonly (Said | undefined)[] }): boolean => {
  const names = beside.map((one) => one?.name);
  if (names.includes("")) return true;
  const [start = -1, end = -1] = names.map((name) => before.findIndex((said) => said.name === name));
  const { block } = before[Math.max(start, end)] ?? {};
  const gone = before.filter((one, at) => at > start && (end === -1 || at < end) && one.block === block);
  return gone.length > 0 && gone.every(({ covers }) => covers.has(cover));
};

/** Whether something new in the words of a thread stands between two letters that were on it, or beside one in the place of others. */
const isWithin = (deed: Deed, { at, cover }: Change): boolean => {
  const { before, after } = deed;
  const [{ block } = {}, known] = [after[at], new Set(["", ...namesOf(before)])];
  const beside = [after.slice(0, at).toReversed(), after.slice(at + 1)].map((side) => side.find((one) => one.block === block && known.has(one.name)));
  const on = beside.filter((one) => one?.covers.has(cover) === true).length;
  return on === 2 || (on === 1 && isInPlace(deed, { cover, beside }));
};

/** Whether a block has the comment of one that is no more, as when two are joined, of one of two that had the same id for a moment, or of one that an undo brings back by another id. */
const isSucceeding = ({ before, after, back }: Deed, { name, cover }: Change): boolean => {
  const holders = before.filter((said) => isBlock(said.name) && said.covers.has(cover)).map((said) => said.name);
  const [was, left, twice] = [new Set(namesOf(before)), new Set(namesOf(after)), twiceIn(namesOf(before))];
  return holders.length === 0 ? back === true || !was.has(name) : holders.some((holder) => !left.has(holder) || twice.includes(holder));
};

/** The thread on a block that another one has too, or that none has though nobody took it away. */
const blocksWrong = (all: readonly Said[], entries: readonly Entry[]): string[] => {
  const held = all.filter(({ name }) => isBlock(name)).flatMap(({ covers }) => Array.from(covers));
  const there = new Set(namesOf(all.filter(({ isBlank }) => isBlank !== true)));
  const lost = entries.filter(({ name, cover, isOn, by }) => isOn && by.size === 1 && isBlock(name) && there.has(name) && !held.includes(cover));
  return twiceIn(held).map((cover) => `${cover} is on two blocks`).concat(lost.map(({ name, cover }) => `${cover} should be on a block, as it was on ${name}`));
};

/** Who counts as having changed what is said of something that stood twice then. */
const A_COPY = "a copy";

const coversOf = (all: readonly Said[]): string[] => all.flatMap(({ covers }) => Array.from(covers));

const kindOf = (cover: string): string => cover.split(" ").slice(0, 1).join();

const suggestionOf = (cover: string): string => cover.split(" ").slice(1).join();

/** The suggestions that someone made, by their ids, and all that anyone saw. */
interface Suggestions {
  made: Set<string>;
  seen: Set<string>;
}

/** Notes which suggestions a deed made: those that nobody saw before it. */
const suggestionsNoted = ({ made, seen }: Suggestions, { before, after }: Deed): void => {
  for (const cover of coversOf(before)) seen.add(suggestionOf(cover));
  const fresh = coversOf(after).map(suggestionOf).filter((s) => !seen.has(s));
  for (const s of fresh) made.add(s);
};

/** Whether a letter has a suggestion that nobody made: the Store proposes again what someone brought back of another's, when nothing tells any more what it read. */
const isProposedAgain = (covers: Iterable<string>, { cover, made }: { cover: string; made: ReadonlySet<string> }): boolean =>
  [...covers].some((other) => kindOf(other) === kindOf(cover) && !isComment(other) && !made.has(suggestionOf(other)));

/** What is said of a letter that should not be, or not said that should. A copy that someone proposes has not what others said at once of the letter it copies. */
const letterWrong = ({ name, covers }: Said, { entries, made }: { entries: readonly Entry[]; made: ReadonlySet<string> }): string[] => {
  const known = entries.filter((entry) => entry.name === name);
  const isCopy = known.some(({ cover, by }) => cover.startsWith("ins ") && covers.has(cover) && by.has(A_COPY));
  const own = known.filter(({ cover }) => !isCopy || covers.has(cover));
  const stray = [...covers].filter((cover) => !own.some((entry) => entry.cover === cover || isProposedAgain([cover], { cover: entry.cover, made }))).map((cover) => `${name} never had ${cover}`);
  return [...stray, ...own.filter(({ cover, isOn, by }) => by.size === 1 && covers.has(cover) !== isOn && !isProposedAgain(covers, { cover, made })).map(({ cover, isOn }) => `${name} ${cover} should be ${isOn ? "on" : "off"}`)];
};

/** What a deed said of everything that is there after it, from what was said before: of what comes back with an earlier version, what was last said, and of what an undo brings back, what was last suggested. */
const changesIn = ({ before, after, earlier, back }: Deed, saidOf: (name: string) => Set<string>): Change[] => {
  const was = new Map(before.map(({ name, covers }) => [name, covers]));
  const lastOf = (name: string): string[] => [...(earlier === true || back === true ? saidOf(name) : [])].filter((cover) => earlier === true || !isComment(cover));
  return after.flatMap(({ name, covers }, at) => {
    const had = was.get(name) ?? new Set(lastOf(name));
    const changed = name === "" ? [] : [...new Set([...covers, ...had])].filter((cover) => covers.has(cover) !== had.has(cover));
    return changed.map((cover) => ({ name, cover, isOn: covers.has(cover), at }));
  });
};

const lettersOf = (all: readonly Said[], name: string): string[] => namesOf(all.filter(({ block }) => block !== undefined && `#${String(block.attrs.id)}` === name));

/** Whether an undo made a block of one id another: it brought back one that this had replaced, or the id that this had, beside this or not. */
const isOther = ({ before, after, back }: Deed, { name, cover }: Change): boolean => {
  const [holder, next] = [before, after].map((all) => all.find((said) => isBlock(said.name) && said.covers.has(cover))?.name ?? name);
  const was = new Set(lettersOf(before, holder ?? name));
  const isBeside = !namesOf(before).includes(next ?? name);
  const isOfWords = was.size > 0 && lettersOf(after, next ?? name).some((letter) => was.has(letter)) === (next !== holder);
  return back === true && (isBeside || isOfWords);
};

/** Whether an undo wrote something, or an agent who wrote a text anew with a footnote that was in it: the number is the agent's then, and no more proposed. */
const isWrittenAnew = ({ back, by }: Deed, { name, isOn }: Change): boolean => back === true || (by === "agent" && name.startsWith("^") && !isOn);

/** Whether letters that someone proposed were proposed in a new cell instead, where they are a copy, which has no thread, or an undo took that back. */
const isProposedElsewhere = ({ before, after, back, suggestions }: Deed, { name, at }: Change): boolean => {
  const was = before.filter((said) => said.name === name && [...said.covers].some((cover) => cover.startsWith("ins ")));
  const homes = [was, after.slice(at, at + 1)].map(([said]) => String(said?.block?.attrs.id));
  return [suggestions, back].includes(true) && was.length > 0 && homes[0] !== homes[1];
};

/** Whether a deed is one that changes what is said so. */
const isAsked = (deed: Deed, change: Change): boolean => {
  const { earlier, comments, suggestions } = deed;
  if (earlier === true) return true;
  return isComment(change.cover) ? comments === true || isOther(deed, change) || isProposedElsewhere(deed, change) : suggestions === true || isWrittenAnew(deed, change);
};

/** The blocks that a deed took away. */
const removedIn = ({ before, after }: Deed): string[] => {
  const left = new Set(namesOf(after));
  return namesOf(before).filter((name) => isBlock(name) && !left.has(name));
};

/** An undo takes back what the person suggested of letters that are not in their copy then too. */
const undone = ({ by, after, back }: Deed, entries: readonly Entry[]): void => {
  const there = new Set(namesOf(after));
  for (const entry of entries) if (back === true && entry.by.has(by) && !isComment(entry.cover) && !there.has(entry.name)) entry.by.add("an undo");
};

/**
 * The threads on blocks before a deed. One goes with its marker when someone who has not seen it splits the block at
 * once, and is no more said of the block it was on: no deed shows that, but the copy before the next one does.
 */
const homesOf = ({ before }: Deed, entries: readonly Entry[]): [string, string][] => {
  const there = new Set(namesOf(before));
  const homes = before.filter(({ name }) => isBlock(name)).flatMap(({ name, covers }) => Array.from(covers, (cover): [string, string] => [name, cover]));
  const isLeft = (entry: Entry): boolean => isBlock(entry.name) && there.has(entry.name) && homes.some(([name, cover]) => cover === entry.cover && name !== entry.name);
  for (const entry of entries.filter(isLeft)) entry.isOn = false;
  return homes;
};

export const ledgerOf = (): Ledger => {
  const entries = new Map<string, Entry>();
  const faults: string[] = [];
  /** The blocks that someone took away. Their ids may be those of others then. */
  const removed = new Set<string>();
  const saidOf = (name: string): Set<string> => new Set([...entries.values()].filter((entry) => entry.name === name && entry.isOn).map(({ cover }) => cover));
  /** Whether a deed may change what is said so, or what is new in a document may have a span: one it had before, or one of the words it stands in. */
  const mayCome = (deed: Deed, change: Change): boolean => {
    if (isAsked(deed, change)) return true;
    if (isBlock(change.name)) return isSucceeding(deed, change);
    return !namesOf(deed.before).includes(change.name) && (entries.has(`${change.name} ${change.cover}`) || (isComment(change.cover) && isWithin(deed, change)));
  };
  const entered = ({ name, cover, isOn }: Omit<Change, "at">, by: readonly string[]): void => {
    const key = `${name} ${cover}`;
    entries.set(key, { name, cover, isOn, by: new Set([...(entries.get(key)?.by ?? []), ...by]) });
  };
  const suggestions: Suggestions = { made: new Set(), seen: new Set() };
  const record = (deed: Deed): void => {
    suggestionsNoted(suggestions, deed);
    const copies = copiesIn(deed);
    undone(deed, [...entries.values()]);
    for (const [name, cover] of homesOf(deed, [...entries.values()])) entered({ name, cover, isOn: true }, []);
    for (const name of removedIn(deed)) removed.add(name);
    for (const change of changesIn(deed, saidOf)) {
      const isCopy = isCopied(deed, [change.name, copies]);
      if (!isCopy && !mayCome(deed, change)) faults.push(`${deed.by}: ${change.name} ${change.isOn ? "got" : "lost"} ${change.cover}`);
      entered(change, isCopy ? [deed.by, A_COPY] : [deed.by]);
    }
  };
  return {
    record,
    faultsIn: (doc) => {
      const [all, known] = [saidIn(doc), [...entries.values()]];
      return [...faults, ...all.filter(({ name }) => name !== "" && !isBlock(name)).flatMap((said) => letterWrong(said, { entries: known, made: suggestions.made })), ...blocksWrong(all, known.filter(({ name }) => !removed.has(name)))];
    },
  };
};
