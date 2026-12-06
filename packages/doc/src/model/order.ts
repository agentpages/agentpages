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

const canEnd = (chain: Chain | undefined, row: NestedRow): boolean => chain === undefined || precedes(chain.last, row);

/** The most of these blocks that already sort in the order they are in. */
const inOrder = (rows: NestedRow[]): NestedRow[] => {
  const byLength: Chain[] = [];
  for (const row of rows) {
    let length = byLength.length;
    while (!canEnd(byLength[length - 1], row)) length -= 1;
    byLength[length] = { last: row, rest: byLength[length - 1] };
  }
  const kept = rowsIn(byLength.at(-1));
  return rows.filter((row) => kept.has(row));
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

const runsIn = (siblings: NestedRow[], kept: Set<NestedRow>): Run[] => {
  const first: Run = { rows: [], after: undefined, before: undefined };
  const runs = [first];
  let run = first;
  for (const row of siblings) {
    if (kept.has(row)) {
      run.before = row.index;
      run = { rows: [], after: row.index, before: undefined };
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
  const kept = keeping(siblings, inOrder(siblings.filter(stayed)));
  return runsIn(siblings, kept).flatMap((run) => indexed(run, random));
};
