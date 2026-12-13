import { type Board, type BoardEnd, idsWithin, lineEnds, type NewThing, renamedThings } from "@agentpages/board";
import type { Point } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";

/** How far a copy stands from what it was made of, so that both are seen. */
export const APART: Point = { x: 16, y: 16 };

/** Some elements in the order that they are painted. */
export const inOrder = (board: Board, ids: readonly string[]): string[] => [...board.elements.keys()].filter((id) => ids.includes(id));

/** An element of a board as it can be made again, with all that it holds. */
const thingOf = (board: Board, id: string): NewThing[] => {
  const element = board.elements.get(id);
  if (element === undefined) return [];
  const { id: _, kind, ...set } = element;
  return [{ id, kind, set, holds: board.childrenOf(id).flatMap((child) => thingOf(board, child)) }];
};

/** Elements as they can be made again. */
export const thingsOf = (board: Board, ids: readonly string[]): NewThing[] => inOrder(board, ids).flatMap((id) => thingOf(board, id));

const isPair = (value: unknown): value is [number, number] => Array.isArray(value) && value.length === 2;

const isPoint = (value: unknown): value is BoardPoint => typeof value === "object" && value !== null && "x" in value && "y" in value && typeof value.x === "number" && typeof value.y === "number";

/** The same things so far from where they were. An end that is bound stays so. */
export const shiftedThings = (things: readonly NewThing[], by: Point): NewThing[] => {
  const shifted = (value: unknown): unknown => {
    if (isPoint(value)) return { x: Math.round(value.x + by.x), y: Math.round(value.y + by.y) };
    return value;
  };
  const shift = ({ set = {}, holds = [], ...thing }: NewThing): NewThing => {
    const { at } = set;
    return {
      ...thing,
      set: { ...set, ...(isPair(at) && { at: [Math.round(at[0] + by.x), Math.round(at[1] + by.y)] }), ...("from" in set && { from: shifted(set.from), to: shifted(set.to) }) },
      holds: holds.map(shift),
    };
  };
  return things.map(shift);
};

/** The same things with the ends of lines as points that are bound to what is not among them, as they are somewhere else. */
export const freedThings = (board: Board, things: readonly NewThing[]): NewThing[] => {
  const inside = new Set(idsWithin(things));
  const isInside = (end: BoardEnd): boolean => "x" in end || inside.has(end.element);
  const freedLine = (id: string): { from?: BoardEnd; to?: BoardEnd } => {
    const line = board.elements.get(id);
    const ends = line?.kind === "line" ? lineEnds(line, board) : undefined;
    if (line?.kind !== "line" || ends === undefined) return {};
    return { from: isInside(line.from) ? line.from : rounded(ends[0]), to: isInside(line.to) ? line.to : rounded(ends[1]) };
  };
  const free = ({ id = "", set = {}, holds = [], ...thing }: NewThing): NewThing => ({ ...thing, id, set: { ...set, ...freedLine(id) }, holds: holds.map(free) });
  return things.map(free);
};

const rounded = ({ x, y }: BoardPoint): BoardPoint => ({ x: Math.round(x), y: Math.round(y) });

/** The same things under new ids. */
export const copiesOf = (things: readonly NewThing[], newId: () => string): NewThing[] => {
  const names = new Map(idsWithin(things).map((id) => [id, newId()]));
  return renamedThings(things, (id) => names.get(id) ?? id);
};
