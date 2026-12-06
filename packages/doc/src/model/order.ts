import { indexBetween } from "@agentpages/protocol";
import type { NestedRow } from "./outline.js";

type Maybe = NestedRow | undefined;

/** What siblings sort by. */
interface Sorted {
  id: string;
  index: string;
}

/** TREE-3: whether two blocks sort in this order. A block that is not there is on either end. */
export const precedes = (one: Sorted | undefined, other: Sorted | undefined): boolean => {
  if (one === undefined || other === undefined) return true;
  return one.index < other.index || (one.index === other.index && one.id < other.id);
};

/** Blocks in the order they sort, last first. */
interface Chain {
  last: NestedRow;
  rest: Chain | undefined;
}

const rowsIn = (chain: Chain | undefined): Set<NestedRow> => {
  const rows = new Set<NestedRow>();
  for (let link = chain; link !== undefined; link = link.rest) rows.add(link.last);
  return rows;
};

/** The most of these blocks that already sort in the order they are in. */
const inOrder = (rows: NestedRow[]): NestedRow[] => {
  const byLength: Chain[] = [];
  for (const row of rows) {
    let length = byLength.length;
    while (!precedes(byLength[length - 1]?.last, row)) length -= 1;
    byLength[length] = { last: row, rest: byLength[length - 1] };
  }
  const kept = rowsIn(byLength.at(-1));
  return rows.filter((row) => kept.has(row));
};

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
  const ahead = inOrder(siblings.filter(stayed));
  const done: NestedRow[] = [];
  for (const row of siblings) {
    if (ahead[0] === row) ahead.shift();
    const last = done.at(-1);
    const fits = row.index !== "" && precedes(last, row) && precedes(row, ahead[0]);
    done.push(fits ? row : { ...row, index: indexAfter(last, { ahead, random }) });
  }
  return done;
};
