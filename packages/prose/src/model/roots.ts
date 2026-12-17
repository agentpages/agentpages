import * as Y from "yjs";
import { type Again, entriesIn, keyOf, lettersIn, runOfNew, yjsOf } from "./again.js";
import { byKey, joinedBy, lastUpTo } from "./ranges.js";
import { Unreadable } from "./unreadable.js";

/** Letters of a client that an entry says the same of, and what: which client wrote those they replace, and how many clocks on. Nothing is said of the others. */
interface Stretch {
  from: number;
  to: number;
  was: { client: number; by: number } | null;
}

const unsaid = (from: number, to: number): Stretch => ({ from, to, was: null });

/** All letters of a client, as what its entries say parts them. Each entry says it up to the next one. */
const stretchesOf = (entries: readonly Again[]): Stretch[] => {
  const all = entries.slice(0, 1).map(({ copy }) => unsaid(0, copy));
  for (const [at, { copy, length, client, clock }] of entries.entries()) {
    const next = entries[at + 1]?.copy ?? Infinity;
    const to = Math.min(copy + length, next);
    all.push({ from: copy, to, was: { client, by: clock - copy } }, unsaid(to, next));
  }
  return all;
};

/** Finds the stretch that a letter is in. */
const stretchesIn = (yjs: Y.Doc): ((id: Y.ID) => Stretch) => {
  const entries = entriesIn(yjs).toSorted((one, other) => one.copy - other.copy);
  const said = new Map([...byKey(entries, ({ by }) => by)].map(([client, own]) => [client, stretchesOf(own)]));
  return ({ client, clock }) => {
    const list = said.get(client);
    return list === undefined ? unsaid(0, Infinity) : (lastUpTo(list, [clock, ({ from }) => from]) ?? unsaid(0, Infinity));
  };
};

/** Follows the entries from a letter to the first one, with how far ahead letters go the same way. One entry is on the way once. */
const followedIn = (yjs: Y.Doc): ((id: Y.ID) => { first: Y.ID; to: number }) => {
  const [stretchAt, most] = [stretchesIn(yjs), entriesIn(yjs).length];
  return (id) => {
    let [first, after] = [id, Infinity];
    for (let passed = 0; passed <= most; passed += 1) {
      const { to, was } = stretchAt(first);
      after = Math.min(after, to - first.clock);
      if (was === null) return { first, to: id.clock + after };
      first = Y.createID(was.client, first.clock + was.by);
    }
    throw new Unreadable("Letters written again are said to be in place of each other.");
  };
};

/** Reads which letter each letter of a document is: the first one, by the entries from each copy to the one it replaced. */
export const rootsOf = (yjs: Y.Doc): ((id: Y.ID) => Y.ID) => {
  const followed = followedIn(yjs);
  return (id) => followed(id).first;
};

/** Which markers stand in a text, in its order. */
export const markersIn = (text: Y.Text): Y.ID[] => {
  const rootOf = rootsOf(yjsOf(text));
  return lettersIn(text, ({ content }) => content instanceof Y.ContentType).map(({ id }) => rootOf(id));
};

/** Follows some entries to the first letters, from each letter once. Letters that are in place of each other are an error. */
export const checkEntries = (yjs: Y.Doc, entries: readonly Again[]): void => {
  const followed = followedIn(yjs);
  for (const { client, from, to } of [...joinedBy(entries.map(runOfNew)).values()].flat()) {
    let clock = from;
    while (clock !== to) clock = followed(Y.createID(client, clock)).to;
  }
};

/** Whether something is the marker of a block that stands in a text: another one is not it too. */
export const takenIn = (text: Y.Text): ((id: Y.ID) => boolean) => {
  const [markers, rootOf] = [new Set(markersIn(text).map(keyOf)), rootsOf(yjsOf(text))];
  return (id) => markers.has(keyOf(rootOf(id)));
};
