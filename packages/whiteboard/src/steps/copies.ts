import { type Board, type BoardElement, type BoardEnd, idsWithin, lineEnds, type NewThing, renamedThings } from "@agentpages/board";
import type { Point } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";

/** How far a copy stands from what it was made of, so that both are seen. */
export const APART: Point = { x: 16, y: 16 };

/** Some elements in the order that they are painted. */
export const inOrder = (board: Board, ids: readonly string[]): string[] => [...board.elements.keys()].filter((id) => ids.includes(id));

/** An element of a board as it can be made again, with all that it holds. */
const thingOf = (board: Board, element: BoardElement): NewThing => {
  const { id, kind, ...set } = element;
  const holds = [...board.elements.values()].filter((child) => board.parentOf(child.id) === id).map((child) => thingOf(board, child));
  return { id, kind, set, holds };
};

/** Elements as they can be made again. */
export const thingsOf = (board: Board, ids: readonly string[]): NewThing[] =>
  [...board.elements.values()].filter(({ id }) => ids.includes(id)).map((element) => thingOf(board, element));

const isPair = (value: unknown): value is [number, number] => Array.isArray(value);

const isPoint = (value: unknown): value is BoardPoint => value instanceof Object && "x" in value;

const shiftedPoint = (point: BoardPoint, by: Point): BoardPoint => ({ x: Math.round(point.x + by.x), y: Math.round(point.y + by.y) });

/** The same things so far from where they were. An end that is bound stays so. */
export const shiftedThings = (things: readonly NewThing[], by: Point): NewThing[] => {
  const shift = ({ set = {}, holds, ...thing }: NewThing): NewThing => {
    const { at, from, to } = set;
    return {
      ...thing,
      set: {
        ...set,
        ...(isPair(at) && { at: [Math.round(at[0] + by.x), Math.round(at[1] + by.y)] }),
        ...(isPoint(from) && { from: shiftedPoint(from, by) }),
        ...(isPoint(to) && { to: shiftedPoint(to, by) }),
      },
      ...(holds !== undefined && { holds: holds.map(shift) }),
    };
  };
  return things.map(shift);
};

/** The same things with the ends of lines as points that are bound to what is not among them, as they are somewhere else. */
export const freedThings = (board: Board, ids: readonly string[]): NewThing[] => {
  const inside = new Set(idsWithin(thingsOf(board, ids)));
  const isInside = (end: BoardEnd): boolean => "element" in end && inside.has(end.element);
  const freed = (element: BoardElement): Record<string, unknown> => {
    const { id: _, kind: __, ...set } = element;
    const free = element.kind === "line" ? { line: element, ends: lineEnds(element, board) } : undefined;
    return free?.ends === undefined
      ? set
      : { ...set, from: isInside(free.line.from) ? free.line.from : rounded(free.ends[0]), to: isInside(free.line.to) ? free.line.to : rounded(free.ends[1]) };
  };
  const free = (element: BoardElement): NewThing => ({
    id: element.id,
    kind: element.kind,
    set: freed(element),
    holds: [...board.elements.values()].filter((child) => board.parentOf(child.id) === element.id).map(free),
  });
  return [...board.elements.values()].filter(({ id }) => ids.includes(id)).map(free);
};

const rounded = ({ x, y }: BoardPoint): BoardPoint => ({ x: Math.round(x), y: Math.round(y) });

/** The same things under new ids. */
export const copiesOf = (things: readonly NewThing[], newId: () => string): NewThing[] => {
  const names = new Map(idsWithin(things).map((id) => [id, newId()]));
  return renamedThings(things, (id) => names.get(id) ?? newId());
};
