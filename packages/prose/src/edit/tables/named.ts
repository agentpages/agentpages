import { diffArrays } from "diff";
import type { Node } from "prosemirror-model";
import { most } from "../../model/numbers.js";
import { withAttrs } from "../../model/places.js";
import { type Grid, gridOf, type GridPlace, type GridSlot, tableOf, upTo } from "../../model/tables/grid.js";
import { retexted } from "./content.js";

/** The texts of one row or one column. */
type Line = readonly string[];

/** A new row or column, and the old one that it is. */
type Pair = [now: number, was: number];

interface Sides<T> {
  was: T;
  now: T;
}

const linesOf = ({ rows, width, slots }: Grid, axis: keyof GridPlace): Line[] => {
  const lines = upTo(axis === "row" ? rows.length : width).map((): string[] => []);
  for (const slot of slots) lines[slot[axis]]?.push(slot.node.textContent);
  return lines;
};

const keyOf = (line: Line = []): string => line.join("\n");

const sharedIn = (texts: ReadonlySet<string>, line: Line): number => line.filter((text) => text !== "" && texts.has(text)).length;

/** Which lines are those that have most texts of them, in their order. */
const likest = ({ was, now }: Sides<readonly Line[]>): Pair[] => {
  const texts = now.map((line) => new Set(line));
  let next = 0;
  return was.flatMap((line, at): Pair[] => {
    const shared = texts.map((one, place) => (place < next ? 0 : sharedIn(one, line)));
    const best = most([0, ...shared]);
    if (best === 0) return [];
    next = shared.indexOf(best) + 1;
    return [[next - 1, at]];
  });
};

const oneByOne = (lines: readonly Line[]): Pair[] => lines.map((_, at) => [at, at]);

/** The lines that stay in an order that all have, and between two of them the likest, or one by one when there are as many. */
const alignedIn = ({ was, now }: Sides<readonly Line[]>): Pair[] => {
  const pairs: Pair[] = [];
  const [from, to] = [{ was: 0, now: 0 }, { was: 0, now: 0 }];
  const pairBetween = (): void => {
    const gap = { was: was.slice(from.was, to.was), now: now.slice(from.now, to.now) };
    for (const [one, other] of gap.was.length === gap.now.length ? oneByOne(gap.now) : likest(gap)) pairs.push([from.now + one, from.was + other]);
    Object.assign(from, to);
  };
  for (const { count, added, removed } of diffArrays(was.map(keyOf), now.map(keyOf))) {
    if (!added && !removed) pairBetween();
    to.was += added ? 0 : count;
    to.now += removed ? 0 : count;
    if (!added && !removed) pairBetween();
  }
  pairBetween();
  return pairs;
};

/** Which line each new one is. As many as there were are those, one by one, unless more of them stay in another place. */
const pairedIn = ({ was, now }: Sides<readonly Line[]>): Map<number, number> => {
  const stays = (pairs: readonly Pair[]): number => pairs.filter(([at, old]) => keyOf(now[at]) === keyOf(was[old])).length;
  const [inPlace, aligned] = [oneByOne(now), alignedIn({ was, now })];
  return new Map(was.length === now.length && stays(inPlace) >= stays(aligned) ? inPlace : aligned);
};

const placeKey = (row: number | undefined, col: number | undefined): string => `${String(row)},${String(col)}`;

/** A new cell that says all it is, in the place of an old one: its column and its texts have the ids of those. */
const namedAs = (slot: GridSlot, { node: old }: GridSlot): GridSlot => {
  const column: unknown = old.attrs.column;
  return { ...slot, node: withAttrs(retexted(old, slot.node.children), { ...slot.node.attrs, column }) };
};

/** A table that says all it is, written in the place of another. Rows, columns and texts that are still there keep their ids. */
export const tableNamedAs = (now: Node, was: Node): Node => {
  const [before, after] = [gridOf(was), gridOf(now)];
  const pairs = (axis: keyof GridPlace): Map<number, number> => pairedIn({ was: linesOf(before, axis), now: linesOf(after, axis) });
  const [rows, cols] = [pairs("row"), pairs("col")];
  const there = new Map(before.slots.map((slot) => [placeKey(slot.row, slot.col), slot]));
  return tableOf(now, {
    ...after,
    rows: after.rows.map((row, at) => before.rows[rows.get(at) ?? -1] ?? row),
    slots: after.slots.map((slot) => {
      const old = there.get(placeKey(rows.get(slot.row), cols.get(slot.col)));
      return old === undefined ? slot : namedAs(slot, old);
    }),
  });
};
