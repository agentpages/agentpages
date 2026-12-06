import { indexesBetween } from "@agentpages/protocol";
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

/** Whether a block sorts after the last one that keeps its index. Between the two there must be room for blocks that need a new one. */
const hasRoom = (row: NestedRow, { last, isNext }: { last: Maybe; isNext: boolean }): boolean => {
  if (last === undefined) return true;
  return isNext ? precedes(last, row) : last.index < row.index;
};

export interface Ordering {
  /** Whether a block had this parent before. */
  stayed: (row: NestedRow) => boolean;
  random: () => number;
}

/** The siblings that keep their index. */
const keeping = (siblings: NestedRow[], anchors: NestedRow[]): Set<NestedRow> => {
  const kept = new Set<NestedRow>();
  const ahead = [...anchors];
  let last: Maybe;
  let previous: Maybe;
  for (const row of siblings) {
    if (row.index !== "" && hasRoom(row, { last, isNext: last === previous }) && !isPast(row, ahead[0])) {
      kept.add(row);
      last = row;
    }
    if (ahead[0] === row) ahead.shift();
    previous = row;
  }
  return kept;
};

/** Blocks between two siblings that keep their index, or before the first one or after the last. */
interface Run {
  rows: NestedRow[];
  after: string | undefined;
  before: string | undefined;
}

const runAfter = (after?: string): Run => ({ rows: [], after, before: undefined });

const runsIn = (siblings: NestedRow[], kept: Set<NestedRow>): Run[] => {
  let run = runAfter();
  const runs = [run];
  for (const row of siblings) {
    if (kept.has(row)) {
      run.before = row.index;
      run = runAfter(row.index);
      runs.push(run);
    } else run.rows.push(row);
  }
  return runs.filter(({ rows }) => rows.length > 0);
};

const indexed = ({ rows, after, before }: Run, random: () => number): [NestedRow, string | undefined][] => {
  const indexes = indexesBetween({ after, before }, { count: rows.length, random });
  return rows.map((row, place) => [row, indexes[place]]);
};

/** The new indexes that sort siblings in the order they are in. As few as possible of those that stayed get one. */
export const newIndexes = (siblings: NestedRow[], { stayed, random }: Ordering): [NestedRow, string | undefined][] => {
  const kept = keeping(siblings, inOrder(siblings.filter(stayed), precedes));
  return runsIn(siblings, kept).flatMap((run) => indexed(run, random));
};
