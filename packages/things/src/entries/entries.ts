import type * as Y from "yjs";
import { sortedBy } from "./sorted.js";

/** What the roots of a document hold: the entries of each, by its name. */
export type Entries = ReadonlyMap<string, ReadonlyMap<string, unknown>>;

/** Entries that an edit writes before they are in a document. */
export type EntryDraft = ReadonlyMap<string, Map<string, unknown>>;

/** Entries sorted by their key. Yjs has them in the order they arrived, which is another one for everyone. */
export const byKey = (entries: Iterable<[string, unknown]>): [string, unknown][] => sortedBy([...entries], ([key]) => key);

/** What a document holds in some roots, and the same for everyone who has the same updates. */
export const entriesIn = (yjs: Y.Doc, roots: readonly string[]): EntryDraft => new Map(roots.map((root) => [root, new Map(byKey(yjs.getMap(root).entries()))]));

export const draftOf = (entries: Entries): EntryDraft => new Map([...entries].map(([root, held]) => [root, new Map(held)]));

const NONE: ReadonlyMap<string, unknown> = new Map();

/** The entries of a root. */
export const inRoot = (entries: Entries, root: string): ReadonlyMap<string, unknown> => entries.get(root) ?? NONE;

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** Whether what was sent is the same as a value that JSON holds. */
export const isSame = (held: unknown, sent: unknown): boolean => {
  if (!isObject(held) || !isObject(sent)) return held === sent;
  const [one, other] = [Object.entries(held), new Map<string, unknown>(Object.entries(sent))];
  return one.length === other.size && one.every(([key, value]) => isSame(value, other.get(key)));
};

/** The keys under which two maps hold something else. */
export const changedKeys = ([was, now]: [ReadonlyMap<string, unknown>, ReadonlyMap<string, unknown>]): string[] =>
  [...new Set([...was.keys(), ...now.keys()])].filter((key) => was.has(key) !== now.has(key) || !isSame(was.get(key), now.get(key)));

const write = (map: Y.Map<unknown>, [key, held]: [string, ReadonlyMap<string, unknown>]): void => {
  if (held.has(key)) map.set(key, held.get(key));
  else map.delete(key);
};

/** Writes what is different, and nothing else, so that the rest merges with what others write. */
export const writeEntries = (yjs: Y.Doc, [was, now]: [Entries, Entries]): void => {
  for (const [root, held] of now) {
    const map = yjs.getMap(root);
    const changed = changedKeys([inRoot(was, root), held]);
    for (const key of changed) write(map, [key, held]);
  }
};
