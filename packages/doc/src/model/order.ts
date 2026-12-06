import { indexBetween } from "@agentpages/protocol";
import type { NestedRow } from "./outline.js";

type Maybe = NestedRow | undefined;

/** What siblings sort by. */
interface Sorted {
  id: string;
  index: string;
}

/** TREE-3: whether two siblings sort in this order. */
export const precedes = (one: Sorted, other: Sorted): boolean =>
  one.index < other.index || (one.index === other.index && one.id < other.id);

/** Items in the order they sort, last first. */
interface Chain<T> {
  last: T;
  rest: Chain<T> | undefined;
}

const itemsIn = <T>(chain: Chain<T> | undefined): Set<T> => {
  const items = new Set<T>();
  for (let link = chain; link !== undefined; link = link.rest) items.add(link.last);
  return items;
};

/** The most of these items that already sort in the order they are in. */
export const inOrder = <T>(items: T[], sortsBefore: (one: T, other: T) => boolean): T[] => {
  const byLength: Chain<T>[] = [];
  const canEnd = (chain: Chain<T> | undefined, item: T): boolean => chain === undefined || sortsBefore(chain.last, item);
  for (const item of items) {
    let length = byLength.length;
    while (!canEnd(byLength[length - 1], item)) length -= 1;
    byLength[length] = { last: item, rest: byLength[length - 1] };
  }
  const kept = itemsIn(byLength.at(-1));
  return items.filter((item) => kept.has(item));
};

const isPast = (row: NestedRow, next: Maybe): boolean => next !== undefined && precedes(next, row);

const indexAfter = (last: Maybe, { ahead, random }: { ahead: NestedRow[]; random: () => number }): string => {
  const after = last?.index ?? "";
  const next = ahead.find(({ index }) => index > after);
  return indexBetween(next === undefined ? { after } : { after, before: next.index }, random);
};

export interface Ordering {
  /** Whether a block had this parent before. */
  stayed: (row: NestedRow) => boolean;
  random: () => number;
}

/** Siblings with the indexes that sort them in the order they are in. As few as possible of those that stayed get a new one. */
export const ordered = (siblings: NestedRow[], { stayed, random }: Ordering): NestedRow[] => {
  const ahead = inOrder(siblings.filter(stayed), precedes);
  const done: NestedRow[] = [];
  for (const row of siblings) {
    const last = done.at(-1);
    const fits = row.index !== "" && (last === undefined || precedes(last, row)) && !isPast(row, ahead[0]);
    done.push(fits ? row : { ...row, index: indexAfter(last, { ahead, random }) });
    if (ahead[0] === row) ahead.shift();
  }
  return done;
};
